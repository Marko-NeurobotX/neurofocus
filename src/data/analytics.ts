"use client";

import { useEffect, useState } from "react";
import type { ExerciseId, ExerciseResult, ResultValidation } from "@/domain/types";
import { type ApiClient, api as defaultApi } from "./api";
import { inAccount } from "./auth";
import type { PersistError } from "./errors";
import { useAuth, useSyncState } from "./hooks";

/**
 * Typed access to the server's per-user analytics (Django: /api/v1/analytics/*,
 * /api/v1/exercise-results/). These are summaries computed in PostgreSQL; no
 * trial-level data is downloaded. Results are compared only within one
 * configKey + taskVersion, exactly as the server groups them.
 */

export interface Point {
  id: string;
  completedAt: string;
  value: number | null;
  accuracy: number;
  medianRtMs: number | null;
  validation: ResultValidation["status"];
}

export interface Overview {
  summary: {
    exerciseResults: number;
    focusSessions: number;
    focusedMinutes: number;
    distractions: number;
    activeDays: number;
    activeDaysLast7: number;
    currentStreakDays: number;
    validation: Record<ResultValidation["status"], number>;
    exercises: { exerciseId: ExerciseId; count: number; lastCompletedAt: string }[];
  };
  week: { exercises: number; focusSessions: number; focusedMinutes: number; activeBuckets: number };
  programs: { programs: { programId: string; started: number; completed: number; abandoned: number; active: number }[]; active: { programId: string; stepsDone: number; steps: number } | null };
  balance: { total: number; urges: { total: number; resisted: number; gaveIn: number } };
  recentResults: (Point & { exerciseId: ExerciseId; configKey: string; taskVersion: number; level: string; primaryMetric: string })[];
}

export interface Activity {
  range: "7d" | "month" | "week";
  bucket: "day" | "week";
  buckets: { start: string; exercises: number; focusSessions: number; focusedMinutes: number; urges: number; interruptions: number }[];
  totals: { exercises: number; focusSessions: number; focusedMinutes: number; activeBuckets: number };
}

export interface ConfigGroup {
  configKey: string;
  taskVersion: number;
  level: string;
  variant: string | null;
  primaryMetric: string;
  direction: "lower" | "higher" | null;
  count: number;
  comparable: boolean;
  latest: Point;
}

export interface Trend {
  configKey: string;
  taskVersion: number;
  primaryMetric: string | null;
  direction: "lower" | "higher" | null;
  count: number;
  comparable: boolean;
  minimumForTrend: number;
  points: Point[];
}

export interface DistractionPatterns {
  total: number;
  byTrigger: { trigger: string; origin: "internal" | "external"; count: number }[];
  byHour: { hour: number; count: number }[];
  byWeekday: { isoWeekday: number; count: number }[];
  urges: { total: number; resisted: number; gaveIn: number };
}

export interface Page<T> {
  count: number;
  next: string | null;
  previous: string | null;
  results: T[];
}

export type HistoryItem = Omit<ExerciseResult, "trials"> & { validation: ResultValidation; trialCount: number };

export function historyPath(f: { exercise?: string; level?: string; configKey?: string; page: number; pageSize: number }) {
  const q = new URLSearchParams({ page: String(f.page), page_size: String(f.pageSize) });
  if (f.exercise) q.set("exercise", f.exercise);
  if (f.level) q.set("level", f.level);
  if (f.configKey) q.set("config_key", f.configKey);
  return `exercise-results/?${q}`;
}

export const tzParam = () => {
  try {
    return encodeURIComponent(Intl.DateTimeFormat().resolvedOptions().timeZone);
  } catch {
    return "UTC";
  }
};

export type Loaded<T> = { status: "idle" | "loading" } | { status: "ready"; data: T } | { status: "error"; error: PersistError };

/**
 * Fetches one analytics path while the account is online. `null` path = do not fetch.
 * Refetches when the outbox finished sending, so freshly synced records appear.
 */
export function useServerData<T>(path: string | null, client: ApiClient = defaultApi): Loaded<T> {
  const { status } = useAuth();
  const sync = useSyncState();
  const enabled = status === "signed-in" && path !== null;
  // A new key (path, or the outbox count after a sync) means fetch again.
  const key = enabled ? `${path}#${sync?.pending ?? 0}` : null;
  const [res, setRes] = useState<{ key: string; path: string; value: Loaded<T> } | null>(null);

  useEffect(() => {
    if (!key || !path) return;
    let live = true;
    client
      .request<T>("GET", path)
      .then(({ data }) => {
        if (live) setRes({ key, path, value: { status: "ready", data } });
      })
      .catch((error: PersistError) => {
        if (live) setRes({ key, path, value: { status: "error", error } });
      });
    return () => {
      live = false;
    };
  }, [key, path, client]);

  if (!enabled || !key) return { status: "idle" };
  if (res?.key === key) return res.value;
  // Same view refreshing (e.g. after a sync): keep showing the last data meanwhile.
  if (res?.path === path && res.value.status === "ready") return res.value;
  return { status: "loading" };
}

/** True when server analytics can be shown (signed in and the server confirmed the session). */
export function useServerAnalyticsAvailable() {
  const { status } = useAuth();
  return { available: status === "signed-in", inAccount: inAccount(status), status };
}
