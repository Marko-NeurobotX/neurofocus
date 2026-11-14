import type { ActiveFocus } from "@/lib/focus/timer";

/**
 * Persists the in-progress focus session separately from saved records,
 * so a reload or navigation never loses a running timer.
 */
const KEY = "neurofocus:active-focus:v1";

let current: ActiveFocus | null = null;
let hydrated = false;
const listeners = new Set<() => void>();

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  try {
    const raw = localStorage.getItem(KEY);
    current = raw ? (JSON.parse(raw) as ActiveFocus) : null;
  } catch {
    current = null;
  }
}

export const activeFocusStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (!hydrated) {
      hydrate();
      listener();
    }
    return () => listeners.delete(listener);
  },
  getSnapshot(): ActiveFocus | null {
    return current;
  },
  getServerSnapshot(): ActiveFocus | null {
    return null;
  },
  set(next: ActiveFocus | null) {
    current = next;
    try {
      if (next) localStorage.setItem(KEY, JSON.stringify(next));
      else localStorage.removeItem(KEY);
    } catch {
      // keep working in memory
    }
    listeners.forEach((l) => l());
  },
};
