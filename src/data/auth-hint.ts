/**
 * Remembers only *whether* this browser was last signed in, so the app waits for
 * the session check instead of flashing local data first. Holds no token, no id,
 * no email: authentication itself is the HttpOnly session cookie.
 */
export const AUTH_HINT_KEY = "neurofocus:auth-hint";

export type AuthHint = "signed-in" | null;

export function readAuthHint(): AuthHint {
  try {
    return typeof window !== "undefined" && window.localStorage.getItem(AUTH_HINT_KEY) === "signed-in" ? "signed-in" : null;
  } catch {
    return null;
  }
}

export function writeAuthHint(hint: AuthHint) {
  try {
    if (hint) window.localStorage.setItem(AUTH_HINT_KEY, hint);
    else window.localStorage.removeItem(AUTH_HINT_KEY);
  } catch {
    // storage blocked: the hint is only an optimisation
  }
}
