import type {
  AppData,
  DistractionEvent,
  ExerciseResult,
  FocusSession,
  Preferences,
  Profile,
  ProgramRun,
} from "@/domain/types";
import { LocalStorageRepository, emptyData } from "./adapters/local-storage";
import { readAuthHint } from "./auth-hint";
import { PersistError, type WriteReceipt, type WriteResult, isPersistError } from "./errors";
import type { NeuroFocusRepository } from "./repository";
import type { SyncHandle, SyncState } from "./sync";

export type StoreStatus = "loading" | "ready" | "corrupt";

export interface StoreState {
  status: StoreStatus;
  /** True once loading finished (also when data turned out to be unreadable). */
  ready: boolean;
  data: AppData;
  /** Writes started but not yet confirmed by the repository. */
  pendingWrites: number;
  /** Problem reading data. "corrupt" blocks writes; "unavailable" means nothing will persist. */
  loadError: PersistError | null;
  /** Most recent failed write, until dismissed or a later write succeeds. */
  lastWriteError: PersistError | null;
  /** Incremented on every failed write, so the UI can announce repeated failures. */
  writeErrorCount: number;
  /** Outbox status of the signed-in account (queued records, failures); null for guests. */
  sync: SyncState | null;
}

const initialState: StoreState = {
  status: "loading",
  ready: false,
  data: emptyData(),
  pendingWrites: 0,
  loadError: null,
  lastWriteError: null,
  writeErrorCount: 0,
  sync: null,
};

const toError = (e: unknown) => (isPersistError(e) ? e : new PersistError("unknown", String((e as Error)?.message ?? e), { cause: e }));

/**
 * External store used through `useSyncExternalStore`.
 *
 * Writes are optimistic for responsiveness, but never reported as saved until
 * the repository confirms. Every action resolves to a WriteResult:
 * "saved" (confirmed), "queued" (durable on this device, waiting for the server;
 * the record stays visible with a pending label) or a failure. On failure the
 * optimistic change is rolled back explicitly — not by re-reading, which can
 * itself fail during an outage — so the UI never shows data stored nowhere, and
 * the caller keeps its input for a retry. Writes run one at a time, in order.
 */
export function createStore(initialRepository: NeuroFocusRepository, opts: { held?: boolean } = {}) {
  let repository = initialRepository;
  let state = initialState;
  let loadStarted = false;
  /** While held, nothing loads (e.g. until we know whether the user is signed in). */
  let held = opts.held ?? false;
  /** Bumped on every repository switch so a slow load from the old one cannot land. */
  let generation = 0;
  let queue: Promise<unknown> = Promise.resolve();
  let resyncAfterQueue = false;
  let unsubscribeExternal: (() => void) | null = null;
  let unsubscribeSync: (() => void) | null = null;
  const listeners = new Set<() => void>();

  const emit = () => listeners.forEach((l) => l());
  const patch = (p: Partial<StoreState>) => {
    state = { ...state, ...p };
    emit();
  };

  async function load() {
    const gen = generation;
    try {
      const data = await repository.load();
      if (gen !== generation) return;
      patch({ status: "ready", ready: true, data, loadError: null });
    } catch (e) {
      if (gen !== generation) return;
      const error = toError(e);
      if (error.code === "corrupt") {
        // Keep memory empty and refuse writes: the stored text must not be overwritten.
        patch({ status: "corrupt", ready: true, data: emptyData(), loadError: error });
      } else {
        // Storage unavailable: the app works in memory; every write will report failure.
        patch({ status: "ready", ready: true, data: state.data, loadError: error });
      }
    }
  }

  function ensureLoaded() {
    if (loadStarted || held || listeners.size === 0) return;
    loadStarted = true;
    void load();
    const sync = (repository as { sync?: SyncHandle }).sync;
    if (sync) {
      unsubscribeSync = sync.subscribe(() => patch({ sync: sync.getState() }));
      patch({ sync: sync.getState() });
    }
    unsubscribeExternal =
      repository.subscribe?.(() => {
        // Another tab changed the data. Reload now, or after our own writes settle.
        if (state.pendingWrites > 0) resyncAfterQueue = true;
        else void load();
      }) ?? null;
  }

  /**
   * Runs a write in order. `optimistic` is applied immediately; if the write fails,
   * `revert` undoes exactly that change on the current data, and a best-effort
   * re-read follows.
   */
  function write(optimistic: ((d: AppData) => AppData) | null, op: () => Promise<unknown>, revert?: (d: AppData) => AppData): Promise<WriteResult> {
    if (state.status === "corrupt") {
      return Promise.resolve({ ok: false, error: state.loadError ?? new PersistError("corrupt", "Stored data is unreadable") });
    }
    if (optimistic) patch({ data: optimistic(state.data) });
    patch({ pendingWrites: state.pendingWrites + 1 });

    const run = async (): Promise<WriteResult> => {
      try {
        const receipt = (await op()) as Partial<WriteReceipt> | undefined;
        patch({ pendingWrites: state.pendingWrites - 1, lastWriteError: null });
        return { ok: true, status: receipt?.queued ? "queued" : "saved", ...(receipt?.validation ? { validation: receipt.validation } : {}) };
      } catch (e) {
        const error = toError(e);
        resyncAfterQueue = true;
        patch({
          data: revert ? revert(state.data) : state.data,
          pendingWrites: state.pendingWrites - 1,
          lastWriteError: error,
          writeErrorCount: state.writeErrorCount + 1,
        });
        return { ok: false, error };
      } finally {
        if (state.pendingWrites === 0 && resyncAfterQueue) {
          resyncAfterQueue = false;
          await load();
        }
      }
    };
    const p = queue.then(run, run);
    queue = p;
    return p;
  }

  return {
    subscribe(listener: () => void) {
      listeners.add(listener);
      ensureLoaded();
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => state,
    /**
     * Points the store at another repository (signing in or out). Waits for queued
     * writes against the old one, then shows a loading state and reads the new one.
     * Nothing is copied between repositories.
     */
    async useRepository(next: NeuroFocusRepository) {
      held = false;
      if (next === repository) {
        ensureLoaded();
        return;
      }
      await queue.catch(() => undefined);
      generation += 1;
      unsubscribeExternal?.();
      unsubscribeExternal = null;
      unsubscribeSync?.();
      unsubscribeSync = null;
      repository = next;
      loadStarted = false;
      state = { ...initialState };
      emit();
      ensureLoaded();
    },
    /** Lets a held store load with its current repository. */
    release() {
      held = false;
      ensureLoaded();
    },
    repository: () => repository,
    getServerSnapshot: () => initialState,
    /** Resolves when all queued writes have settled (tests, navigation guards). */
    settled: () => queue.then(() => undefined),
    /** For tests: stop listening to other tabs. */
    dispose: () => unsubscribeExternal?.(),

    actions: {
      saveProfile(profile: Profile) {
        const before = state.data.profile;
        return write((d) => ({ ...d, profile }), () => repository.saveProfile(profile), (d) => ({ ...d, profile: before }));
      },
      updatePreferences(p: Partial<Preferences>) {
        const before = Object.fromEntries(Object.keys(p).map((k) => [k, state.data.preferences[k as keyof Preferences]])) as Partial<Preferences>;
        return write(
          (d) => ({ ...d, preferences: { ...d.preferences, ...p } }),
          () => repository.updatePreferences(p),
          (d) => ({ ...d, preferences: { ...d.preferences, ...before } }),
        );
      },
      addSession(session: FocusSession, interruptions: DistractionEvent[]) {
        const ids = new Set(interruptions.map((i) => i.id));
        return write(
          (d) => ({ ...d, sessions: [session, ...d.sessions], distractions: [...interruptions, ...d.distractions] }),
          () => repository.addSession(session, interruptions),
          (d) => ({ ...d, sessions: d.sessions.filter((s) => s.id !== session.id), distractions: d.distractions.filter((x) => !ids.has(x.id)) }),
        );
      },
      addDistraction(event: DistractionEvent) {
        return write(
          (d) => ({ ...d, distractions: [event, ...d.distractions] }),
          () => repository.addDistractions([event]),
          (d) => ({ ...d, distractions: d.distractions.filter((x) => x.id !== event.id) }),
        );
      },
      deleteDistraction(id: string) {
        const index = state.data.distractions.findIndex((x) => x.id === id);
        const removed = state.data.distractions[index];
        return write(
          (d) => ({ ...d, distractions: d.distractions.filter((x) => x.id !== id) }),
          () => repository.deleteDistraction(id),
          (d) => (removed && !d.distractions.some((x) => x.id === id) ? { ...d, distractions: [...d.distractions.slice(0, index), removed, ...d.distractions.slice(index)] } : d),
        );
      },
      async addExerciseResult(result: ExerciseResult) {
        const previous = state.data.exerciseResults.find((r) => r.id === result.id);
        const out = await write(
          (d) => ({ ...d, exerciseResults: [result, ...d.exerciseResults.filter((r) => r.id !== result.id)] }),
          () => repository.addExerciseResult(result),
          (d) => ({ ...d, exerciseResults: previous ? d.exerciseResults.map((r) => (r.id === result.id ? previous : r)) : d.exerciseResults.filter((r) => r.id !== result.id) }),
        );
        // Keep the server's scoring check with the record, as a reload from the account would.
        if (out.ok && out.validation) {
          const validation = out.validation;
          patch({ data: { ...state.data, exerciseResults: state.data.exerciseResults.map((r) => (r.id === result.id ? { ...r, validation } : r)) } });
        }
        return out;
      },
      saveProgramRun(run: ProgramRun) {
        const previous = state.data.programRuns.find((r) => r.id === run.id);
        return write(
          (d) => ({ ...d, programRuns: [run, ...d.programRuns.filter((r) => r.id !== run.id)] }),
          () => repository.saveProgramRun(run),
          (d) => ({ ...d, programRuns: previous ? d.programRuns.map((r) => (r.id === run.id ? previous : r)) : d.programRuns.filter((r) => r.id !== run.id) }),
        );
      },
      async clearAll(): Promise<WriteResult> {
        try {
          await queue;
          await repository.clearAll();
          patch({ status: "ready", data: emptyData(), loadError: null, lastWriteError: null });
          return { ok: true, status: "saved" };
        } catch (e) {
          const error = toError(e);
          patch({ lastWriteError: error, writeErrorCount: state.writeErrorCount + 1 });
          return { ok: false, error };
        }
      },
      dismissWriteError() {
        patch({ lastWriteError: null });
      },
      /** Re-reads storage (e.g. after the user freed space in another tab). */
      reload() {
        return load();
      },
      /** Raw text of unreadable data, for the recovery download. */
      corruptRaw(): string | null {
        return repository.readRaw?.(state.loadError?.key) ?? null;
      },
      /** User-initiated: keep a copy of unreadable data under a recovery key, then start with empty data. */
      async startFresh(): Promise<WriteResult> {
        if (!repository.quarantineCorrupt) return { ok: false, error: new PersistError("unknown", "Recovery is not supported") };
        try {
          await repository.quarantineCorrupt(state.loadError?.key);
          await load();
          return { ok: true, status: "saved" };
        } catch (e) {
          return { ok: false, error: toError(e) };
        }
      },
    },
  };
}

export const localRepository = new LocalStorageRepository();
export const appStore = createStore(localRepository, { held: readAuthHint() !== null });
export type AppStore = ReturnType<typeof createStore>;
export type AppActions = AppStore["actions"];
