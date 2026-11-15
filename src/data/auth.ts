import type { Preferences, Profile } from "@/domain/types";
import { type ApiClient, api as defaultApi } from "./api";
import { createHttpRepository } from "./adapters/http";
import { writeAuthHint } from "./auth-hint";
import { PersistError, isPersistError } from "./errors";
import type { NeuroFocusRepository } from "./repository";
import { type AppStore, appStore, localRepository } from "./store";

/**
 * Account state. Signing in points the app store at the Django API; signing out
 * points it back at this browser's localStorage. Local data is never deleted or
 * uploaded automatically (see ./import.ts for the user-chosen upload).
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
  | "anonymous" // server reachable, not signed in
  | "signed-in"
  | "unavailable"; // no API reachable (offline, or deployed without the backend)

export interface AuthState {
  status: AuthStatus;
  user: Me | null;
}

const SERVER_SNAPSHOT: AuthState = { status: "checking", user: null };

export type AuthResult = { ok: true } | { ok: false; error: PersistError };

const fail = (e: unknown): AuthResult => ({
  ok: false,
  error: isPersistError(e) ? e : new PersistError("unknown", String((e as Error)?.message ?? e), { cause: e }),
});

export function createAuth(deps: { client: ApiClient; store: Pick<AppStore, "useRepository" | "getSnapshot" | "subscribe">; local: NeuroFocusRepository }) {
  const { client, store, local } = deps;
  const remote = createHttpRepository(client);
  let state: AuthState = { status: "checking", user: null };
  let booted = false;
  const listeners = new Set<() => void>();

  const set = (next: AuthState) => {
    state = next;
    listeners.forEach((l) => l());
  };

  async function signedIn(user: Me) {
    writeAuthHint("signed-in");
    set({ status: "signed-in", user });
    await store.useRepository(remote);
  }

  async function signedOut(status: "anonymous" | "unavailable") {
    writeAuthHint(null);
    set({ status, user: null });
    await store.useRepository(local);
  }

  async function check() {
    try {
      const { data } = await client.request<Me>("GET", "me/");
      await signedIn(data);
    } catch (e) {
      const code = isPersistError(e) ? e.code : "unknown";
      await signedOut(code === "unauthorized" ? "anonymous" : "unavailable");
    }
  }

  let lastErrorCount = 0;

  return {
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    getSnapshot: () => state,
    getServerSnapshot: () => SERVER_SNAPSHOT,

    /** Runs the first session check once per page load. */
    boot() {
      if (booted) return;
      booted = true;
      void check();
      // A write rejected as unauthorized means the session expired: re-check, which falls back to local data.
      store.subscribe(() => {
        const s = store.getSnapshot();
        if (s.writeErrorCount !== lastErrorCount) {
          lastErrorCount = s.writeErrorCount;
          if (s.lastWriteError?.code === "unauthorized" && state.status === "signed-in") void check();
        }
      });
    },
    recheck: check,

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

    async changePassword(currentPassword: string, newPassword: string): Promise<AuthResult> {
      try {
        await client.request("POST", "auth/password/", { currentPassword, newPassword });
        return { ok: true };
      } catch (e) {
        return fail(e);
      }
    },

    /** Permanently deletes the account and every server record. Local browser data is untouched. */
    async deleteAccount(password: string): Promise<AuthResult> {
      try {
        await client.request("DELETE", "me/", { password });
      } catch (e) {
        return fail(e);
      }
      await signedOut("anonymous");
      return { ok: true };
    },
  };
}

export const auth = createAuth({ client: defaultApi, store: appStore, local: localRepository });
export type Auth = ReturnType<typeof createAuth>;
