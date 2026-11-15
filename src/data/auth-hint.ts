/**
 * Remembers which account this browser was last signed in to, so that:
 * - the app waits for the session check instead of flashing guest data, and
 * - during a server outage or after the session expired, the app stays in that
 *   account's context (its cached data and its own queued records) instead of
 *   silently becoming a guest.
 * Holds only the user id (a UUID, not a secret). Authentication itself is the
 * HttpOnly session cookie; no token is ever stored here.
 */
export const AUTH_HINT_KEY = "neurofocus:auth-hint";

export type AuthHint = { userId: string | null } | null;

export function readAuthHint(): AuthHint {
  try {
    if (typeof window === "undefined") return null;
    const raw = window.localStorage.getItem(AUTH_HINT_KEY);
    if (!raw) return null;
    if (raw === "signed-in") return { userId: null }; // written by earlier versions
    const parsed = JSON.parse(raw) as { userId?: unknown };
    return typeof parsed.userId === "string" ? { userId: parsed.userId } : null;
  } catch {
    return null;
  }
}

export function writeAuthHint(userId: string | null) {
  try {
    if (userId) window.localStorage.setItem(AUTH_HINT_KEY, JSON.stringify({ userId }));
    else window.localStorage.removeItem(AUTH_HINT_KEY);
  } catch {
    // storage blocked: the hint is only an optimisation
  }
}
