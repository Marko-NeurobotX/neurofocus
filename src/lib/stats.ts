import { TRIGGERS } from "@/domain/catalog";
import type { DistractionEvent, ExerciseId, ExerciseResult, FocusSession, TriggerId } from "@/domain/types";
import { addDays, dayKey, lastNDays, startOfDay, startOfWeek } from "./dates";

export interface DayBucket {
  key: string;
  date: Date;
  mine: number;
  demo: number;
}

/** Focused minutes per day, split by data source so demo can be drawn differently. */
export function focusMinutesByDay(sessions: FocusSession[], days: Date[]): DayBucket[] {
  const buckets = new Map(days.map((d) => [dayKey(d), { key: dayKey(d), date: d, mine: 0, demo: 0 }]));
  for (const s of sessions) {
    const b = buckets.get(dayKey(s.startedAt));
    if (!b) continue;
    const minutes = s.focusedSeconds / 60;
    if (s.source === "demo") b.demo += minutes;
    else b.mine += minutes;
  }
  return [...buckets.values()].map((b) => ({ ...b, mine: Math.round(b.mine), demo: Math.round(b.demo) }));
}

export function weekDays(now: Date | number = Date.now()) {
  const start = startOfWeek(now);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export function sessionsOn(sessions: FocusSession[], date: Date | number) {
  const key = dayKey(date);
  return sessions.filter((s) => dayKey(s.startedAt) === key);
}

export function inLastDays<T>(items: T[], getDate: (x: T) => string, days: number, now: Date | number = Date.now()) {
  const from = startOfDay(lastNDays(days, now)[0]).getTime();
  return items.filter((x) => new Date(getDate(x)).getTime() >= from);
}

export function totalFocusMinutes(sessions: FocusSession[]) {
  return Math.round(sessions.reduce((sum, s) => sum + s.focusedSeconds, 0) / 60);
}

export function triggerCounts(events: DistractionEvent[]) {
  const counts = new Map<TriggerId, { mine: number; demo: number }>();
  for (const e of events) {
    const c = counts.get(e.trigger) ?? { mine: 0, demo: 0 };
    if (e.source === "demo") c.demo += 1;
    else c.mine += 1;
    counts.set(e.trigger, c);
  }
  return [...counts.entries()]
    .map(([trigger, c]) => ({ trigger, ...c, total: c.mine + c.demo }))
    .sort((a, b) => b.total - a.total);
}

export function originShare(events: DistractionEvent[]) {
  if (events.length === 0) return { internal: 0, external: 0 };
  const origin = new Map(TRIGGERS.map((t) => [t.id, t.origin]));
  const internal = events.filter((e) => origin.get(e.trigger) === "internal").length;
  const pct = Math.round((internal / events.length) * 100);
  return { internal: pct, external: 100 - pct };
}

export type TimeWindow = "morning" | "afternoon" | "evening" | "night";

export function timeWindowOf(date: Date | string): TimeWindow {
  const h = new Date(date).getHours();
  if (h < 6) return "night";
  if (h < 12) return "morning";
  if (h < 18) return "afternoon";
  return "evening";
}

/** Urges per 3-hour block of the day: 8 buckets starting at midnight. */
export function urgesByBlock(events: DistractionEvent[]) {
  const blocks = Array.from({ length: 8 }, (_, i) => ({ start: i * 3, mine: 0, demo: 0 }));
  for (const e of events) {
    const b = blocks[Math.floor(new Date(e.at).getHours() / 3)];
    if (e.source === "demo") b.demo += 1;
    else b.mine += 1;
  }
  return blocks;
}

export function peakWindow(events: DistractionEvent[]): TimeWindow | null {
  if (events.length === 0) return null;
  const counts: Record<TimeWindow, number> = { morning: 0, afternoon: 0, evening: 0, night: 0 };
  for (const e of events) counts[timeWindowOf(e.at)] += 1;
  return (Object.entries(counts) as [TimeWindow, number][]).sort((a, b) => b[1] - a[1])[0][0];
}

export function resistedPercent(urges: DistractionEvent[]) {
  const withOutcome = urges.filter((u) => u.outcome);
  if (withOutcome.length === 0) return null;
  return Math.round((withOutcome.filter((u) => u.outcome === "resisted").length / withOutcome.length) * 100);
}

export function exerciseSeries(results: ExerciseResult[], id: ExerciseId) {
  return results
    .filter((r) => r.exerciseId === id)
    .toSorted((a, b) => a.completedAt.localeCompare(b.completedAt));
}

/** Primary-metric value of a result. */
export function primaryValue(r: ExerciseResult) {
  return r.metrics[r.primaryMetric] ?? 0;
}

/** The configuration with the most results for an exercise — the only fair series to plot. */
export function dominantConfig(results: ExerciseResult[], id: ExerciseId) {
  const counts = new Map<string, number>();
  for (const r of results) if (r.exerciseId === id) counts.set(r.configKey, (counts.get(r.configKey) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
