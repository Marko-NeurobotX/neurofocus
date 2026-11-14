import type { ActiveFocus } from "@/lib/focus/timer";
import { type PersistError, fromStorageException } from "./errors";

/**
 * Persists the in-progress focus session separately from saved records,
 * so a reload or navigation never loses a running timer. Changes made in
 * another tab (pause, log, finish) are picked up through the storage event.
 */
export const ACTIVE_FOCUS_KEY = "neurofocus:active-focus:v1";

let current: ActiveFocus | null = null;
let hydrated = false;
let lastError: PersistError | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

function readStored(): ActiveFocus | null {
  try {
    const raw = localStorage.getItem(ACTIVE_FOCUS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as ActiveFocus;
    return typeof parsed?.startedAt === "number" && typeof parsed?.plannedMinutes === "number" ? parsed : null;
  } catch {
    // An unreadable timer is not worth blocking the app for; it is left in storage untouched.
    return null;
  }
}

function hydrate() {
  if (hydrated || typeof window === "undefined") return;
  hydrated = true;
  current = readStored();
  window.addEventListener("storage", (e) => {
    if (e.key !== ACTIVE_FOCUS_KEY && e.key !== null) return;
    current = readStored();
    emit();
  });
}

export const activeFocusStore = {
  subscribe(listener: () => void) {
    listeners.add(listener);
    if (!hydrated) {
      hydrate();
      listener();
    }
    return () => {
      listeners.delete(listener);
    };
  },
  getSnapshot(): ActiveFocus | null {
    return current;
  },
  getServerSnapshot(): ActiveFocus | null {
    return null;
  },
  /** Last failure to persist the running timer (it keeps running in memory). */
  getError(): PersistError | null {
    return lastError;
  },
  /** Updates the timer. Returns false when it could not be persisted (memory still updates). */
  set(next: ActiveFocus | null): boolean {
    current = next;
    let ok = true;
    try {
      if (next) localStorage.setItem(ACTIVE_FOCUS_KEY, JSON.stringify(next));
      else localStorage.removeItem(ACTIVE_FOCUS_KEY);
      lastError = null;
    } catch (e) {
      lastError = fromStorageException(e);
      ok = false;
    }
    emit();
    return ok;
  },
};
