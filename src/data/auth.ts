import type { Preferences, Profile } from "@/domain/types";
import { type ApiClient, api as defaultApi } from "./api";
import { readAuthHint, writeAuthHint } from "./auth-hint";
import { PersistError, isPersistError, isTransient } from "./errors";
import { type OutboxStore, createIdbOutbox } from "./outbox";
import type { NeuroFocusRepository } from "./repository";
import { type AppStore, appStore, localRepository } from "./store";
import { createSyncRepository } from "./sync";

/**
 * Account state and the switch between guest and account storage.
 *
 * Signed in, the app store reads and writes through a per-account sync
 * repository (./sync.ts). That account context is kept when the server cannot
 * be reached ("offline") or the session ran out ("expired"): the app shows the
 * account's last known data and queues new records for that account, instead of
 * silently becoming a guest. Queued records are sent only after `GET /me/`
 * confirms the same user id, so they can never reach another account.
 * A network error is never treated as "not signed in"; only the server can say that.
 */

export interface Me {
  id: string;
  email: string;
  isStaff: boolean;
  roles: string[];
  dateJoined: string;
  profile: Profile & { timezone: string; researchConsent: boolean };
  preferences: Preferences;
}

export type AuthStatus =
  | "checking" // first session check not finished
  | "anonymous" // server reachable, not signed in: guest mode
  | "signed-in" // identity confirmed by the server
  | "offline" // signed-in account, but the server cannot be reached right now
  | "expired" // signed-in account, but the server says the session is no longer valid
  | "unavailable"; // no server and no remembered account: guest mode

export interface AuthState {
  status: AuthStatus;
  /** Server-confirmed user (signed-in), or null. */
  user: Me | null;
  /** User id of the account context (signed-in, offline, expired). */
  owner: string | null;
  /** Email of the account context, from the server or the cached snapshot. */
  email: string | null;
  /** Records on this device that belong to a different account, still waiting to be sent. */
  otherAccountsPending: number;
}

/** True when the app is working for an account (possibly without a connection). */
export const inAccount = (s: AuthStatus) => s === "signed-in" || s === "offline" || s === "expired";

const SERVER_SNAPSHOT: AuthState = { status: "checking", user: null, owner: null, email: null, otherAccountsPending: 0 };

export type AuthResult = { ok: true } | { ok: false; error: PersistError };

export interface ConsentState {
  current: { version: string; title: string; body: string; publishedAt: string } | null;
  status: { valid: boolean; version: string | null; grantedAt: string | null; needsReconfirmation: boolean };
  history: { action: string; version: string | null; at: string; source: string }[];
}

const fail = (e: unknown): AuthResult => ({
  ok: false,
  error: isPersistError(e) ? e : new PersistError("unknown", String((e as Error)?.message ?? e), { cause: e }),
});

type AccountRepository = ReturnType<typeof createSyncRepository>;

export interface AuthDeps {
  client: ApiClient;
  store: Pick<AppStore, "useRepository" | "getSnapshot" | "subscribe" | "repository" | "actions">;
  local: NeuroFocusRepository;
  outbox: OutboxStore;
  /** Probe delays while offline (ms); injectable for tests. */
  probeDelays?: number[];
  setTimer?: (fn: () => void, ms: number) => () => void;
}

const PROBE_DELAYS = [3_000, 6_000, 12_000, 24_000, 48_000, 60_000];

export function createAuth(deps: AuthDeps) {
  const { client, store, local, outbox } = deps;
  const probeDelays = deps.probeDelays ?? PROBE_DELAYS;
  const setTimer =
    deps.setTimer ??
    ((fn, ms) => {
      const t = setTimeout(fn, ms);
      return () => clearTimeout(t);
    });
  let state: AuthState = { ...SERVER_SNAPSHOT };
  let booted = false;
  let checking: Promise<void> | null = null;
  let probes = 0;
  let cancelProbe: (() => void) | null = null;
  const repos = new Map<string, AccountRepository>();
  const listeners = new Set<() => void>();

  const set = (next: Partial<AuthState>) => {
    state = { ...state, ...next };
    listeners.forEach((l) => l());
  };

  function repoFor(owner: string): AccountRepository {
    let repo = repos.get(owner);
    if (!repo) {
      repo = createSyncRepository({
        owner,
        client,
        outbox,
        // Only the account currently in use reacts; a background repo stays paused.
        onUnreachable: () => {
          if (state.owner === owner && state.status === "signed-in") void goOffline(owner);
        },
        onAuthExpired: () => {
          if (state.owner === owner && state.status !== "expired") void goExpired(owner);
        },
      });
      repos.set(owner, repo);
    }
    return repo;
  }

  function pauseOthers(owner: string | null) {
    for (const [id, repo] of repos) if (id !== owner) repo.sync.pause();
  }

  async function refreshOtherPending(owner: string | null) {
    try {
      const ops = await outbox.list();
      set({ otherAccountsPending: ops.filter((o) => o.owner !== owner).length });
    } catch {
      set({ otherAccountsPending: 0 });
    }
  }

  async function cachedEmail(owner: string) {
    try {
      return (await outbox.getSnapshot(owner))?.email ?? null;
    } catch {
      return null;
    }
  }

  async function activateAccount(owner: string) {
    const repo = repoFor(owner);
    pauseOthers(owner);
    if (store.repository() === repo) await store.actions.reload();
    else await store.useRepository(repo);
    return repo;
  }

  function stopProbe() {
    cancelProbe?.();
    cancelProbe = null;
    probes = 0;
  }

  /** While offline, re-checks the session with growing delays (bounded). */
  function scheduleProbe() {
    cancelProbe?.();
    const delay = probeDelays[Math.min(probes, probeDelays.length - 1)];
    probes += 1;
    cancelProbe = setTimer(() => void check(), delay);
  }

  /** Identity confirmed by the server: use (or switch to) this account and send its queue. */
  async function signedIn(me: Me) {
    stopProbe();
    writeAuthHint(me.id);
    set({ status: "signed-in", user: me, owner: me.id, email: me.email });
    const repo = await activateAccount(me.id);
    repo.sync.resume();
    void refreshOtherPending(me.id);
  }

  async function goOffline(owner: string) {
    const repo = repoFor(owner);
    repo.sync.pause("server-unavailable");
    set({ status: "offline", owner, user: state.owner === owner ? state.user : null, email: state.owner === owner && state.email ? state.email : await cachedEmail(owner) });
    if (store.repository() !== repo) await activateAccount(owner);
    void refreshOtherPending(owner);
    scheduleProbe();
  }

  async function goExpired(owner: string) {
    stopProbe();
    const repo = repoFor(owner);
    repo.sync.pause("auth-expired");
    set({ status: "expired", owner, user: null, email: state.owner === owner && state.email ? state.email : await cachedEmail(owner) });
    if (store.repository() !== repo) await activateAccount(owner);
    void refreshOtherPending(owner);
  }

  /** Guest mode. Queued records of any account stay on this device untouched. */
  async function signedOut(status: "anonymous" | "unavailable") {
    stopProbe();
    pauseOthers(null);
    writeAuthHint(null);
    set({ status, user: null, owner: null, email: null });
    await store.useRepository(local);
    void refreshOtherPending(null);
  }

  async function runCheck() {
    const hint = readAuthHint();
    try {
      const { data } = await client.request<Me>("GET", "me/");
      await signedIn(data);
    } catch (e) {
      const err = isPersistError(e) ? e : new PersistError("unknown", String(e));
      if (err.code === "auth-expired") {
        // The server answered: no valid session. Keep the account context only if we had one.
        if (hint?.userId) await goExpired(hint.userId);
        else await signedOut("anonymous");
      } else if (isTransient(err)) {
        // No answer from the server: this says nothing about the session.
        if (hint?.userId) await goOffline(hint.userId);
        else await signedOut("unavailable");
      } else {
        await signedOut(hint?.userId ? "unavailable" : "anonymous");
      }
    }
  }

  function check(): Promise<void> {
    checking ??= runCheck().finally(() => {
      checking = null;
    });
    return checking;
  }

  function onReconnectHint() {
    if (state.status === "offline" || state.status === "expired") void check();
  }

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    getSnapshot: () => state,
    getServerSnapshot: () => SERVER_SNAPSHOT,

    /** Runs the first session check once per page load and watches for reconnection. */
    boot() {
      if (booted) return;
      booted = true;
      void check();
      if (typeof window !== "undefined") {
        window.addEventListener("online", onReconnectHint);
        // A login in another tab, or a server that came back while this tab was hidden.
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") onReconnectHint();
        });
      }
    },
    recheck: check,
    /** The sync repository of the current account (for status and actions in the UI). */
    currentSync: () => (state.owner ? repoFor(state.owner).sync : null),

    async login(email: string, password: string): Promise<AuthResult> {
      try {
        await client.primeCsrf();
        const { data } = await client.request<Me>("POST", "auth/login/", { email, password });
        await signedIn(data);
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    async register(email: string, password: string, name?: string): Promise<AuthResult> {
      try {
        await client.primeCsrf();
        let { data } = await client.request<Me>("POST", "auth/register/", { email, password, ...(name ? { name } : {}) });
        const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (timezone && timezone !== data.profile.timezone) {
          try {
            const res = await client.request<Me["profile"]>("PATCH", "me/profile/", { timezone });
            data = { ...data, profile: res.data };
          } catch {
            // Not essential: the server falls back to its default zone.
          }
        }
        await signedIn(data);
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    /** Signs out. This account's queued records stay on this device and are sent when it signs in again. */
    async logout(): Promise<AuthResult> {
      try {
        await client.request("POST", "auth/logout/");
      } catch (e) {
        // Even if the request failed, stop using the account in this tab.
        await signedOut("anonymous");
        return fail(e);
      }
      await signedOut("anonymous");
      return { ok: true };
    },

    /** The current consent text, this user's status and history. */
    async consent(): Promise<{ ok: true; data: ConsentState } | { ok: false; error: PersistError }> {
      try {
        return { ok: true, data: (await client.request<ConsentState>("GET", "me/consent/")).data };
      } catch (e) {
        return fail(e) as { ok: false; error: PersistError };
      }
    },

    /**
     * Records an explicit research-consent decision for the version the user read
     * (or a withdrawal). Needs the server; never queued — consent must not be assumed.
     */
    async decideConsent(granted: boolean, version?: string): Promise<{ ok: true; data: ConsentState } | { ok: false; error: PersistError }> {
      try {
        const { data } = await client.request<ConsentState>("POST", "me/consent/", { granted, ...(version ? { version } : {}) });
        if (state.user) set({ user: { ...state.user, profile: { ...state.user.profile, researchConsent: data.status.valid } } });
        return { ok: true, data };
      } catch (e) {
        return fail(e) as { ok: false; error: PersistError };
      }
    },

    /** Asks for a reset link. The server answers the same way whether or not the address has an account. */
    async requestPasswordReset(email: string): Promise<AuthResult> {
      try {
        await client.primeCsrf();
        await client.request("POST", "auth/password-reset/", { email });
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    /** Sets a new password from an emailed link (uid + token). Does not sign in. */
    async confirmPasswordReset(uid: string, token: string, newPassword: string): Promise<AuthResult> {
      try {
        await client.primeCsrf();
        await client.request("POST", "auth/password-reset/confirm/", { uid, token, newPassword });
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    async changePassword(currentPassword: string, newPassword: string): Promise<AuthResult> {
      try {
        await client.request("POST", "auth/password/", { currentPassword, newPassword });
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    /** Permanently deletes the account and every server record, and this account's queued records here. Guest data is untouched. */
    async deleteAccount(password: string): Promise<AuthResult> {
      const owner = state.owner;
      try {
        await client.request("DELETE", "me/", { password });
      } catch (e) {
        return fail(e);
      }
      if (owner) {
        repos.get(owner)?.sync.pause();
        await outbox.removeOwner(owner).catch(() => undefined);
        repos.delete(owner);
      }
      await signedOut("anonymous");
      return { ok: true };
    },
  };
}

export const auth = createAuth({ client: defaultApi, store: appStore, local: localRepository, outbox: createIdbOutbox() });
export type Auth = ReturnType<typeof createAuth>;
