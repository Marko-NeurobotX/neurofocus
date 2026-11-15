import type { AppData, DistractionEvent, ExerciseResult, FocusSession, Preferences, Profile, ProgramRun } from "@/domain/types";
import { newId } from "@/lib/utils";
import { createHttpRepository, fromExport } from "./adapters/http";
import { emptyData } from "./adapters/local-storage";
import type { ApiClient } from "./api";
import { PersistError, type WriteReceipt, isPermanent, isPersistError, isTransient } from "./errors";
import type { AccountSnapshot, OpKind, OpState, OutboxOp, OutboxStore } from "./outbox";
import type { NeuroFocusRepository } from "./repository";

/**
 * Repository for a signed-in account that survives outages.
 *
 * Writes go straight to the server when it is reachable. If the server cannot be
 * reached (or the session expired), the write is stored durably in the outbox
 * under this account's user id and reported as `{ queued: true }`. Queued ops are
 * replayed in order once the account is confirmed online again (`resume()`,
 * called only after `GET /me/` returned the same user id). Every record keeps its
 * client UUID, which the server treats as an idempotency key, so a replay never
 * creates duplicates. Permanent refusals (400/409/403) are marked failed and never
 * retried automatically; the user can export or discard them.
 */

export interface PendingInfo {
  state: OpState;
  kind: OpKind;
}

export interface SyncState {
  owner: string;
  /** True while ops are allowed to go to the server (identity verified, connection up). */
  online: boolean;
  syncing: boolean;
  /** Whether the outbox can store anything on this device. */
  storage: "ok" | "unavailable" | "unknown";
  pending: number;
  failed: number;
  /** Record id → state, for "waiting to sync" labels. */
  records: Record<string, PendingInfo>;
  ops: Pick<OutboxOp, "id" | "kind" | "key" | "state" | "createdAt" | "lastError" | "recordIds">[];
}

export interface SyncHandle {
  getState(): SyncState;
  subscribe(listener: () => void): () => void;
  /** Identity verified and connection up: start sending queued ops. */
  resume(): void;
  /** Stop sending (outage or expired session). New writes are queued. */
  pause(code?: PersistError["code"]): void;
  /** Try queued ops now, ignoring backoff. */
  flushNow(): Promise<void>;
  /** Permanently drops failed ops (after the user chose to). */
  discardFailed(): Promise<void>;
  /** The payloads of failed ops, for a JSON download. */
  failedPayloads(): unknown[];
  /** Waits until in-flight sync work settles (tests). */
  idle(): Promise<void>;
}

export interface SyncDeps {
  owner: string;
  client: ApiClient;
  outbox: OutboxStore;
  /** Connection lost while talking to the server (network / server down). */
  onUnreachable?(error: PersistError): void;
  /** The server said the session is no longer valid. */
  onAuthExpired?(error: PersistError): void;
  now?: () => number;
  /** Backoff timer; injectable for tests. */
  setTimer?: (fn: () => void, ms: number) => () => void;
  random?: () => number;
}

const BASE_DELAY_MS = 2_000;
const MAX_DELAY_MS = 5 * 60_000;
/** Unexpected server errors may be a bug on the server; stop retrying after this many attempts. */
const MAX_SERVER_ERROR_ATTEMPTS = 6;

export function backoffMs(attempts: number, random = Math.random) {
  const base = Math.min(MAX_DELAY_MS, BASE_DELAY_MS * 2 ** Math.max(0, attempts - 1));
  return Math.round(base * (0.8 + random() * 0.4));
}

/** Applies one op to account data, so queued records show up (labelled) and cached snapshots stay current. */
export function applyOp(data: AppData, kind: OpKind, payload: unknown): AppData {
  const byDate = <T,>(get: (x: T) => string) => (a: T, b: T) => get(b).localeCompare(get(a));
  switch (kind) {
    case "result": {
      const r = payload as ExerciseResult;
      return { ...data, exerciseResults: [r, ...data.exerciseResults.filter((x) => x.id !== r.id)].sort(byDate((x) => x.completedAt)) };
    }
    case "session": {
      const { session, interruptions } = payload as { session: FocusSession; interruptions: DistractionEvent[] };
      const ids = new Set(interruptions.map((i) => i.id));
      return {
        ...data,
        sessions: [session, ...data.sessions.filter((s) => s.id !== session.id)].sort(byDate((x) => x.startedAt)),
        distractions: [...interruptions, ...data.distractions.filter((d) => !ids.has(d.id))].sort(byDate((x) => x.at)),
      };
    }
    case "distractions": {
      const events = payload as DistractionEvent[];
      const ids = new Set(events.map((e) => e.id));
      return { ...data, distractions: [...events, ...data.distractions.filter((d) => !ids.has(d.id))].sort(byDate((x) => x.at)) };
    }
    case "deleteDistraction":
      return { ...data, distractions: data.distractions.filter((d) => d.id !== payload) };
    case "programRun": {
      const run = payload as ProgramRun;
      return { ...data, programRuns: [run, ...data.programRuns.filter((r) => r.id !== run.id)].sort(byDate((x) => x.startedAt)) };
    }
    case "preferences":
      return { ...data, preferences: { ...data.preferences, ...(payload as Partial<Preferences>) } };
    case "profile": {
      const { name, goals, onboardedAt } = payload as Profile;
      return { ...data, profile: { name, goals, onboardedAt } };
    }
  }
}

function recordIdsFor(kind: OpKind, payload: unknown): string[] {
  switch (kind) {
    case "result":
      return [(payload as ExerciseResult).id];
    case "session": {
      const p = payload as { session: FocusSession; interruptions: DistractionEvent[] };
      return [p.session.id, ...p.interruptions.map((i) => i.id)];
    }
    case "distractions":
      return (payload as DistractionEvent[]).map((e) => e.id);
    case "deleteDistraction":
      return [payload as string];
    case "programRun":
      return [(payload as ProgramRun).id];
    case "preferences":
      return ["preferences"];
    case "profile":
      return ["profile"];
  }
}

export function createSyncRepository(deps: SyncDeps): NeuroFocusRepository & { sync: SyncHandle } {
  const { owner, client, outbox } = deps;
  const now = deps.now ?? (() => Date.now());
  const random = deps.random ?? Math.random;
  const setTimer =
    deps.setTimer ??
    ((fn, ms) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    });
  const http = createHttpRepository(client);

  /** In-memory mirror of this owner's ops; the outbox store is the durable copy. */
  let ops: OutboxOp[] = [];
  let loaded: Promise<void> | null = null;
  let online = false;
  /** Why we are not online, for "stored nowhere" errors. */
  let offlineCode: PersistError["code"] = "server-unavailable";
  let syncing = false;
  let storage: SyncState["storage"] = "unknown";
  let cancelTimer: (() => void) | null = null;
  let flushing: Promise<void> | null = null;
  let state: SyncState = computeState();
  const listeners = new Set<() => void>();

  function computeState(): SyncState {
    const records: Record<string, PendingInfo> = {};
    for (const op of ops) for (const id of op.recordIds) records[id] = { state: op.state, kind: op.kind };
    return {
      owner,
      online,
      syncing,
      storage,
      pending: ops.filter((o) => o.state !== "failed").length,
      failed: ops.filter((o) => o.state === "failed").length,
      records,
      ops: ops.map(({ id, kind, key, state, createdAt, lastError, recordIds }) => ({ id, kind, key, state, createdAt, lastError, recordIds })),
    };
  }
  const emit = () => {
    state = computeState();
    listeners.forEach((l) => l());
  };

  /** Reads this owner's ops once. Ops left "syncing" by a closed tab are replayed (idempotent). */
  function ensureLoaded() {
    loaded ??= outbox
      .list()
      .then((all) => {
        storage = "ok";
        ops = all.filter((o) => o.owner === owner).map((o) => (o.state === "syncing" ? { ...o, state: "pending" as const } : o));
        emit();
      })
      .catch(() => {
        storage = "unavailable";
        emit();
      });
    return loaded;
  }

  async function persist(op: OutboxOp) {
    await outbox.put(op);
    storage = "ok";
  }

  /** Stores the op durably, merging it with a queued op for the same record where that is safe. */
  async function enqueue(kind: OpKind, key: string, payload: unknown): Promise<void> {
    await ensureLoaded();
    const coalescible = kind === "preferences" || kind === "profile" || kind === "programRun";
    const existing = coalescible ? ops.find((o) => o.kind === kind && o.key === key && o.state === "pending") : undefined;
    const merged = existing && kind === "preferences" ? { ...(existing.payload as object), ...(payload as object) } : payload;
    const op: OutboxOp = existing
      ? { ...existing, payload: merged, recordIds: recordIdsFor(kind, merged) }
      : { id: newId(), owner, kind, key, payload, recordIds: recordIdsFor(kind, payload), createdAt: new Date(now()).toISOString(), state: "pending", attempts: 0, nextAttemptAt: 0 };
    await persist(op);
    ops = existing ? ops.map((o) => (o.id === op.id ? op : o)) : [...ops, op];
    emit();
  }

  function send(op: Pick<OutboxOp, "kind" | "payload">): Promise<unknown> {
    switch (op.kind) {
      case "result":
        return http.addExerciseResult(op.payload as ExerciseResult);
      case "session": {
        const p = op.payload as { session: FocusSession; interruptions: DistractionEvent[] };
        return http.addSession(p.session, p.interruptions);
      }
      case "distractions":
        return http.addDistractions(op.payload as DistractionEvent[]);
      case "deleteDistraction":
        return http.deleteDistraction(op.payload as string);
      case "programRun":
        return http.saveProgramRun(op.payload as ProgramRun);
      case "preferences":
        return http.updatePreferences(op.payload as Partial<Preferences>);
      case "profile":
        return http.saveProfile(op.payload as Profile);
    }
  }

  /** Keeps the cached account copy in step with confirmed writes (best effort). */
  async function touchSnapshot(kind: OpKind, payload: unknown) {
    try {
      const snap = await outbox.getSnapshot(owner);
      // The cached copy stays light like me/state/: no trial-level data.
      const light = kind === "result" ? { ...(payload as ExerciseResult), trials: [], trialCount: (payload as ExerciseResult).trials.length } : payload;
      if (snap) await outbox.putSnapshot({ ...snap, data: applyOp(snap.data, kind, light), savedAt: new Date(now()).toISOString() });
    } catch {
      // only affects what an offline reload can show
    }
  }

  function connectionLost(e: PersistError) {
    online = false;
    offlineCode = e.code;
    emit();
    if (e.code === "auth-expired") deps.onAuthExpired?.(e);
    else deps.onUnreachable?.(e);
  }

  /**
   * One write. Sent directly when online and nothing older is waiting (to keep order);
   * otherwise, or after a transient failure, queued. Rejects only when the write is
   * stored nowhere: a permanent refusal, or a transient failure with no usable outbox.
   */
  async function write(kind: OpKind, key: string, payload: unknown): Promise<WriteReceipt> {
    await ensureLoaded();
    const waiting = ops.some((o) => o.state !== "failed");
    if (online && !waiting) {
      try {
        const sent = (await send({ kind, payload })) as Partial<WriteReceipt> | undefined;
        void touchSnapshot(kind, payload);
        return { queued: false, ...(sent?.validation ? { validation: sent.validation } : {}) };
      } catch (e) {
        if (!isTransient(e)) throw e;
        connectionLost(e as PersistError);
        try {
          await enqueue(kind, key, payload);
        } catch {
          const err = e as PersistError;
          throw new PersistError(err.code, err.message, { status: err.status, notQueued: true, cause: e });
        }
        schedule();
        return { queued: true };
      }
    }
    try {
      await enqueue(kind, key, payload);
    } catch (cause) {
      throw new PersistError(online ? "storage-unavailable" : offlineCode, "Could not keep the change on this device", { notQueued: true, cause });
    }
    schedule();
    if (online) void flush();
    return { queued: true };
  }

  async function updateOp(op: OutboxOp) {
    ops = ops.map((o) => (o.id === op.id ? op : o));
    emit();
    try {
      await persist(op);
    } catch {
      // the in-memory copy still drives this tab; a reload replays from the last durable state
    }
  }

  async function removeOp(id: string) {
    ops = ops.filter((o) => o.id !== id);
    emit();
    try {
      await outbox.remove(id);
    } catch {
      // a leftover op is replayed later; the server ignores the duplicate id
    }
  }

  /**
   * Runs `fn` while holding this account's sync lock, so two tabs never send the
   * same queue at the same time. Returns false when another tab holds it.
   */
  async function exclusive(fn: () => Promise<void>): Promise<boolean> {
    const locks = typeof navigator !== "undefined" ? (navigator as Navigator & { locks?: LockManager }).locks : undefined;
    if (!locks) {
      await fn();
      return true;
    }
    return locks.request(`neurofocus-sync:${owner}`, { ifAvailable: true }, async (lock) => {
      if (!lock) return false;
      await fn();
      return true;
    });
  }

  /** Sends due ops oldest first; stops at the first one that must wait, to keep their order. */
  function flush(force = false): Promise<void> {
    if (flushing) return flushing;
    flushing = (async () => {
      let ran = false;
      try {
        ran = await exclusive(() => drain(force));
      } finally {
        flushing = null;
        if (!ran) {
          // Another tab is sending; look again shortly (its progress shows up via the outbox).
          cancelTimer?.();
          cancelTimer = online ? setTimer(() => {
            loaded = null;
            void ensureLoaded().then(() => flush());
          }, 3_000) : null;
        }
      }
    })();
    return flushing;
  }

  async function drain(force: boolean): Promise<void> {
    {
      // Re-read under the lock: another tab may have sent or added ops meanwhile.
      loaded = null;
      await ensureLoaded();
      syncing = true;
      emit();
      try {
        for (;;) {
          if (!online) break;
          const op = ops.find((o) => o.state === "pending");
          if (!op) break;
          if (!force && op.nextAttemptAt > now()) break;
          await updateOp({ ...op, state: "syncing" });
          try {
            await send(op);
            await removeOp(op.id);
            void touchSnapshot(op.kind, op.payload);
          } catch (e) {
            const err = isPersistError(e) ? e : new PersistError("unknown", String(e));
            const lastError = { code: err.code, message: err.message };
            if (isPermanent(err) || err.code === "unknown") {
              // The server refused this record: keep it for export, never retry it automatically.
              await updateOp({ ...op, state: "failed", attempts: op.attempts + 1, lastError });
              continue;
            }
            const attempts = op.attempts + 1;
            const giveUp = err.code === "server-error" && attempts >= MAX_SERVER_ERROR_ATTEMPTS;
            await updateOp({ ...op, state: giveUp ? "failed" : "pending", attempts, nextAttemptAt: now() + backoffMs(attempts, random), lastError });
            if (err.code === "server-error") {
              if (giveUp) continue;
              break;
            }
            connectionLost(err);
            break;
          }
        }
      } finally {
        syncing = false;
        emit();
        schedule();
      }
    }
  }

  /** Arms one timer for the next due op (bounded exponential backoff). */
  function schedule() {
    cancelTimer?.();
    cancelTimer = null;
    if (!online) return;
    const next = ops.filter((o) => o.state === "pending").sort((a, b) => a.createdAt.localeCompare(b.createdAt))[0];
    if (!next) return;
    cancelTimer = setTimer(() => void flush(), Math.max(0, next.nextAttemptAt - now()));
  }

  const sync: SyncHandle = {
    getState: () => state,
    subscribe(l) {
      listeners.add(l);
      void ensureLoaded();
      return () => listeners.delete(l);
    },
    resume() {
      online = true;
      emit();
      void flush(true);
    },
    pause(code?: PersistError["code"]) {
      online = false;
      if (code) offlineCode = code;
      cancelTimer?.();
      cancelTimer = null;
      emit();
    },
    flushNow: () => flush(true),
    async discardFailed() {
      for (const op of ops.filter((o) => o.state === "failed")) await removeOp(op.id);
    },
    failedPayloads: () => ops.filter((o) => o.state === "failed").map((o) => ({ kind: o.kind, error: o.lastError, record: o.payload })),
    async idle() {
      await ensureLoaded();
      while (flushing) await flushing;
    },
  };

  /** Merges queued (not yet confirmed) records into server or cached data. */
  function withPending(data: AppData) {
    return ops.reduce((d, op) => applyOp(d, op.kind, op.payload), data);
  }

  return {
    sync,
    async load() {
      await ensureLoaded();
      try {
        // The light working copy: results without trials (trialCount only). me/export/ is only for downloads.
        const { data: body } = await client.request<{ data: AppData; account?: { email?: string } }>("GET", "me/state/");
        const data = fromExport(body as never);
        void outbox.putSnapshot({ owner, savedAt: new Date(now()).toISOString(), email: body.account?.email ?? null, data } satisfies AccountSnapshot).catch(() => undefined);
        return withPending(data);
      } catch (e) {
        if (!isTransient(e)) throw e;
        connectionLost(e as PersistError);
        // Show this account's last known data (never guest data), plus what is waiting to be sent.
        const snap = await outbox.getSnapshot(owner).catch(() => null);
        return withPending(snap?.data ?? emptyData());
      }
    },
    async saveProfile(profile) {
      return write("profile", "profile", { name: profile.name, goals: profile.goals, onboardedAt: profile.onboardedAt });
    },
    async updatePreferences(patch) {
      return write("preferences", "preferences", patch);
    },
    addSession: (session, interruptions) => write("session", session.id, { session, interruptions }),
    async addDistractions(events) {
      if (!events.length) return { queued: false };
      return write("distractions", events[0].id, events);
    },
    async deleteDistraction(id) {
      await ensureLoaded();
      // Still only on this device? Remove it from the queued op instead of asking the server.
      for (const op of ops) {
        if (op.state !== "pending" || !op.recordIds.includes(id)) continue;
        if (op.kind === "distractions") {
          const rest = (op.payload as DistractionEvent[]).filter((e) => e.id !== id);
          if (rest.length) await updateOp({ ...op, payload: rest, recordIds: rest.map((e) => e.id) });
          else await removeOp(op.id);
          return { queued: false };
        }
        if (op.kind === "session") {
          const p = op.payload as { session: FocusSession; interruptions: DistractionEvent[] };
          const payload = { ...p, interruptions: p.interruptions.filter((i) => i.id !== id) };
          await updateOp({ ...op, payload, recordIds: recordIdsFor("session", payload) });
          return { queued: false };
        }
      }
      return write("deleteDistraction", id, id);
    },
    addExerciseResult: (result) => write("result", result.id, result),
    saveProgramRun: (run) => write("programRun", run.id, run),
    async clearAll() {
      // Deleting everything needs the server; it is never queued.
      await http.clearAll();
      for (const op of [...ops]) await removeOp(op.id);
      await outbox.removeOwner(owner).catch(() => undefined);
    },
    subscribe(onExternalChange) {
      // Another tab may have queued or synced ops; re-read when this tab becomes visible.
      if (typeof document === "undefined") return () => undefined;
      const handler = () => {
        if (document.visibilityState !== "visible" || flushing) return;
        const before = ops.map((o) => `${o.id}:${o.state}`).join();
        loaded = null;
        void ensureLoaded().then(() => {
          if (ops.map((o) => `${o.id}:${o.state}`).join() !== before) onExternalChange();
        });
      };
      document.addEventListener("visibilitychange", handler);
      return () => document.removeEventListener("visibilitychange", handler);
    },
  };
}
