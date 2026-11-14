import type { DistractionEvent, FocusSession, TriggerId } from "@/domain/types";

/**
 * Focus timer state machine. Time is derived from wall-clock timestamps, never
 * from counting ticks, so background tabs, throttled intervals and reloads
 * cannot make the timer drift.
 */
export interface ActiveFocus {
  id: string;
  goal: string;
  plannedMinutes: number;
  startedAt: number;
  /** Focused milliseconds banked before the current running stretch. */
  bankedMs: number;
  /** Timestamp of the current running stretch, or null when paused. */
  runningSince: number | null;
  interruptions: { id: string; trigger: TriggerId; offsetSeconds: number; at: number; note?: string }[];
  /** Set when the user ends the session before the timer runs out. */
  finishedAt?: number;
}

export function startFocus(id: string, goal: string, plannedMinutes: number, now: number): ActiveFocus {
  return { id, goal: goal.trim(), plannedMinutes, startedAt: now, bankedMs: 0, runningSince: now, interruptions: [] };
}

export function plannedMs(f: ActiveFocus) {
  return f.plannedMinutes * 60_000;
}

/** Focused time so far, capped at the planned duration. */
export function elapsedMs(f: ActiveFocus, now: number) {
  const live = f.runningSince === null ? 0 : Math.max(0, now - f.runningSince);
  return Math.min(plannedMs(f), f.bankedMs + live);
}

export function remainingMs(f: ActiveFocus, now: number) {
  return plannedMs(f) - elapsedMs(f, now);
}

export function isComplete(f: ActiveFocus, now: number) {
  return remainingMs(f, now) <= 0;
}

export function isPaused(f: ActiveFocus) {
  return f.runningSince === null;
}

export function pauseFocus(f: ActiveFocus, now: number): ActiveFocus {
  if (f.runningSince === null) return f;
  return { ...f, bankedMs: elapsedMs(f, now), runningSince: null };
}

export function resumeFocus(f: ActiveFocus, now: number): ActiveFocus {
  if (f.runningSince !== null || isComplete(f, now)) return f;
  return { ...f, runningSince: now };
}

export function finishFocus(f: ActiveFocus, now: number): ActiveFocus {
  return { ...pauseFocus(f, now), finishedAt: f.finishedAt ?? now };
}

/**
 * When the session actually ended: the user's "finish" time, or the moment the
 * planned time ran out — not the later moment the summary was saved.
 */
export function endTime(f: ActiveFocus, now: number) {
  if (f.finishedAt !== undefined) return f.finishedAt;
  if (f.runningSince !== null && isComplete(f, now)) return f.runningSince + (plannedMs(f) - f.bankedMs);
  return now;
}

/** The session is over (time ran out or the user finished) and awaits save or discard. */
export function isOver(f: ActiveFocus, now: number) {
  return f.finishedAt !== undefined || isComplete(f, now);
}

export function logInterruption(
  f: ActiveFocus,
  id: string,
  trigger: TriggerId,
  now: number,
  note?: string,
): ActiveFocus {
  const offsetSeconds = Math.round(elapsedMs(f, now) / 1000);
  const entry = { id, trigger, offsetSeconds, at: now, ...(note ? { note } : {}) };
  return { ...f, interruptions: [...f.interruptions, entry] };
}

/** Longest stretch of focused time between interruptions, in seconds. */
export function longestStretchSeconds(offsets: number[], focusedSeconds: number) {
  const points = [0, ...offsets.filter((o) => o >= 0 && o <= focusedSeconds).sort((a, b) => a - b), focusedSeconds];
  let best = 0;
  for (let i = 1; i < points.length; i++) best = Math.max(best, points[i] - points[i - 1]);
  return best;
}

export function toRecords(
  f: ActiveFocus,
  now: number,
  rating?: FocusSession["rating"],
): { session: FocusSession; interruptions: DistractionEvent[] } {
  const focusedSeconds = Math.round(elapsedMs(f, now) / 1000);
  const session: FocusSession = {
    id: f.id,
    source: "user",
    goal: f.goal,
    plannedMinutes: f.plannedMinutes,
    startedAt: new Date(f.startedAt).toISOString(),
    endedAt: new Date(now).toISOString(),
    focusedSeconds,
    status: focusedSeconds >= f.plannedMinutes * 60 ? "completed" : "ended-early",
    ...(rating ? { rating } : {}),
  };
  const interruptions: DistractionEvent[] = f.interruptions.map((i) => ({
    id: i.id,
    source: "user",
    kind: "interruption",
    sessionId: f.id,
    trigger: i.trigger,
    offsetSeconds: i.offsetSeconds,
    at: new Date(i.at).toISOString(),
    ...(i.note ? { note: i.note } : {}),
  }));
  return { session, interruptions };
}
