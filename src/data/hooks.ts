"use client";

import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import type { DistractionEvent, ExerciseResult, FocusSession } from "@/domain/types";
import type { ExerciseId } from "@/domain/types";
import { getExerciseCopy, getMessages, getIntlLocale } from "@/i18n";
import { activeFocusStore } from "./active-focus";
import { getDemoData } from "./fixtures/demo";
import { auth } from "./auth";
import { appStore } from "./store";

export function useAppState() {
  return useSyncExternalStore(appStore.subscribe, appStore.getSnapshot, appStore.getServerSnapshot);
}

export function useActions() {
  return appStore.actions;
}

export function usePreferences() {
  return useAppState().data.preferences;
}

export function useMessages() {
  const { locale } = usePreferences();
  return useMemo(() => getMessages(locale), [locale]);
}

export function useExerciseCopy(id: ExerciseId) {
  const { locale } = usePreferences();
  return getExerciseCopy(locale, id);
}

/** Copy lookup for lists of exercises, in the user's locale. */
export function useExerciseCopyLookup() {
  const { locale } = usePreferences();
  return useCallback((id: ExerciseId) => getExerciseCopy(locale, id), [locale]);
}

export function useIntlLocale() {
  return getIntlLocale(usePreferences().locale);
}

export interface Records {
  ready: boolean;
  showDemo: boolean;
  /** Newest first. Includes demo records only when the preference is on. */
  sessions: FocusSession[];
  distractions: DistractionEvent[];
  exerciseResults: ExerciseResult[];
  hasUserData: boolean;
}

const byDateDesc = <T,>(get: (x: T) => string) => (a: T, b: T) => get(b).localeCompare(get(a));

export function useRecords(): Records {
  const { ready, data } = useAppState();
  const showDemo = data.preferences.showDemoData;
  return useMemo(() => {
    const hasUserData =
      data.sessions.length + data.distractions.length + data.exerciseResults.length > 0;
    if (!ready || !showDemo) {
      return {
        ready,
        showDemo,
        hasUserData,
        sessions: data.sessions,
        distractions: data.distractions,
        exerciseResults: data.exerciseResults,
      };
    }
    const demo = getDemoData();
    return {
      ready,
      showDemo,
      hasUserData,
      sessions: [...data.sessions, ...demo.sessions].sort(byDateDesc((s) => s.startedAt)),
      distractions: [...data.distractions, ...demo.distractions].sort(byDateDesc((d) => d.at)),
      exerciseResults: [...data.exerciseResults, ...demo.exerciseResults].sort(
        byDateDesc((r) => r.completedAt),
      ),
    };
  }, [ready, showDemo, data.sessions, data.distractions, data.exerciseResults]);
}

export function useActiveFocus() {
  return useSyncExternalStore(
    activeFocusStore.subscribe,
    activeFocusStore.getSnapshot,
    activeFocusStore.getServerSnapshot,
  );
}

/**
 * Re-renders every `intervalMs` while enabled. Returns the current timestamp,
 * or 0 before the first client tick (the clock is never read during prerender).
 */
export function useNow(intervalMs: number, enabled = true) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const tick = () => setNow(Date.now());
    const first = window.setTimeout(tick, 0);
    if (!enabled) return () => window.clearTimeout(first);
    const id = window.setInterval(tick, intervalMs);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(id);
    };
  }, [intervalMs, enabled]);
  return now;
}

export function useAuth() {
  return useSyncExternalStore(auth.subscribe, auth.getSnapshot, auth.getServerSnapshot);
}

export function useAuthActions() {
  return auth;
}

/** Outbox status of the signed-in account (null for guests). */
export function useSyncState() {
  return useAppState().sync;
}

/** "pending" | "syncing" | "failed" while a record waits in the outbox; null once the server confirmed it. */
export function usePendingState(recordId: string | undefined) {
  const sync = useSyncState();
  return recordId ? (sync?.records[recordId]?.state ?? null) : null;
}
