
import { configKey } from "@/domain/exercises";
import type {
  DistractionEvent,
  ExerciseId,
  ExerciseResult,
  FocusSession,
  TriggerId,
} from "@/domain/types";
import { addDays, dayKey, startOfDay } from "@/lib/dates";

/**
 * Deterministic demo history for the 30 days before today.
 * Never includes today, so "today" on the dashboard is always the user's own data.
 * Values are plausible and deliberately uneven; they are not research norms.
 */

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GOALS = [
  "Statistika: poglavlje o regresiji",
  "Pisanje uvoda seminarskog rada",
  "Ponavljanje za kolokvijum iz anatomije",
  "Refaktorisanje modula za prijavu",
  "Čitanje rada o radnoj memoriji",
  "Priprema prezentacije za vježbe",
  "Rješavanje zadataka iz algebre",
  "Pregled bilješki sa predavanja",
];

// Weighted so that patterns are visible: phone and notifications dominate.
const FOCUS_TRIGGERS: TriggerId[] = [
  "phone-urge", "phone-urge", "phone-urge", "notification", "notification",
  "thought", "thought", "person", "noise", "fatigue",
];
const URGE_TRIGGERS: TriggerId[] = [
  "boredom", "boredom", "boredom", "avoidance", "avoidance", "stress",
  "fatigue", "notification", "social", "social",
];

export interface DemoData {
  sessions: FocusSession[];
  distractions: DistractionEvent[];
  exerciseResults: ExerciseResult[];
}

const cache = new Map<string, DemoData>();

export function getDemoData(now: Date = new Date()): DemoData {
  const key = dayKey(now);
  const hit = cache.get(key);
  if (hit) return hit;
  const data = generate(now);
  cache.clear();
  cache.set(key, data);
  return data;
}

function pick<T>(rand: () => number, list: readonly T[]) {
  return list[Math.floor(rand() * list.length)];
}

function generate(now: Date): DemoData {
  const rand = mulberry32(20261101);
  const today = startOfDay(now);
  const sessions: FocusSession[] = [];
  const distractions: DistractionEvent[] = [];
  const exerciseResults: ExerciseResult[] = [];

  for (let back = 30; back >= 1; back--) {
    const day = addDays(today, -back);
    const weekend = day.getDay() === 0 || day.getDay() === 6;
    const sessionCount = weekend ? Math.floor(rand() * 2) : Math.floor(rand() * 3) + (rand() > 0.25 ? 1 : 0);

    let hour = 9 + Math.floor(rand() * 3);
    for (let s = 0; s < sessionCount; s++) {
      const planned = pick(rand, [25, 25, 45, 45, 60, 15]);
      const start = new Date(day);
      start.setHours(hour, Math.floor(rand() * 50), 0, 0);
      const early = rand() < 0.18;
      const focusedSeconds = Math.round(planned * 60 * (early ? 0.45 + rand() * 0.4 : 1));
      const id = `demo_s_${dayKey(day)}_${s}`;
      sessions.push({
        id,
        source: "demo",
        goal: pick(rand, GOALS),
        plannedMinutes: planned,
        startedAt: start.toISOString(),
        endedAt: new Date(start.getTime() + focusedSeconds * 1000 + rand() * 240_000).toISOString(),
        focusedSeconds,
        status: early ? "ended-early" : "completed",
        rating: pick(rand, ["hard", "okay", "okay", "good", "good"] as const),
      });
      const interruptions = Math.floor(rand() * (planned >= 45 ? 4 : 3));
      for (let i = 0; i < interruptions; i++) {
        const offsetSeconds = Math.round(rand() * focusedSeconds);
        distractions.push({
          id: `${id}_d${i}`,
          source: "demo",
          kind: "interruption",
          sessionId: id,
          offsetSeconds,
          at: new Date(start.getTime() + offsetSeconds * 1000).toISOString(),
          trigger: pick(rand, FOCUS_TRIGGERS),
        });
      }
      hour += 2 + Math.floor(rand() * 3);
    }

    const urgeCount = Math.floor(rand() * 4) + (weekend ? 2 : 0);
    for (let u = 0; u < urgeCount; u++) {
      const at = new Date(day);
      // Skew urges toward the evening so the time-of-day insight has something to show.
      const h = rand() < 0.55 ? 19 + Math.floor(rand() * 4) : 8 + Math.floor(rand() * 10);
      at.setHours(h, Math.floor(rand() * 60), 0, 0);
      distractions.push({
        id: `demo_u_${dayKey(day)}_${u}`,
        source: "demo",
        kind: "urge",
        at: at.toISOString(),
        trigger: pick(rand, URGE_TRIGGERS),
        intensity: (1 + Math.floor(rand() * 5)) as 1 | 2 | 3 | 4 | 5,
        outcome: rand() < 0.58 ? "resisted" : "gave-in",
      });
    }

    if (back % 2 === 0 || rand() < 0.25) {
      const at = new Date(day);
      at.setHours(13 + Math.floor(rand() * 5), Math.floor(rand() * 60), 0, 0);
      const which = DEMO_EXERCISES[Math.floor(rand() * DEMO_EXERCISES.length)];
      exerciseResults.push(demoExercise(which, at, (30 - back) / 30, rand, `demo_e_${dayKey(day)}`));
    }
  }

  return {
    sessions: sessions.reverse(),
    distractions: distractions.reverse(),
    exerciseResults: exerciseResults.reverse(),
  };
}

const DEMO_EXERCISES: { id: ExerciseId; variant?: string }[] = [
  { id: "flanker" },
  { id: "stroop" },
  { id: "n-back", variant: "position" },
  { id: "go-no-go", variant: "shapes" },
  { id: "memory-grid", variant: "forward" },
  { id: "visual-search" },
];

/** Plausible intermediate-level summaries. Demo results carry no trial data. */
function demoExercise(
  ex: { id: ExerciseId; variant?: string },
  at: Date,
  progress: number,
  rand: () => number,
  id: string,
): ExerciseResult {
  const noise = rand() - 0.5;
  const r = (n: number) => Math.round(n);
  const base = {
    id,
    schemaVersion: 3 as const,
    taskVersion: 1,
    source: "demo" as const,
    exerciseId: ex.id,
    sessionId: id,
    ...(ex.variant ? { variant: ex.variant } : {}),
    difficulty: { level: "intermediate" as const, params: {}, options: {} },
    configKey: configKey(ex.id, "intermediate", ex.variant, {}),
    seed: 0,
    startedAt: new Date(at.getTime() - 180_000).toISOString(),
    completedAt: at.toISOString(),
    durationMs: 180_000,
    interruptions: 0,
    trials: [],
  };
  switch (ex.id) {
    case "flanker": {
      const c = r(470 - progress * 15 + noise * 40);
      const inc = r(c + 62 - progress * 8 + noise * 20);
      return { ...base, primaryMetric: "interference", accuracy: 0.95, medianRtMs: r((c + inc) / 2),
        metrics: { accuracy: 0.95, rtCongruent: c, rtNeutral: c + 12, rtIncongruent: inc, interference: inc - c, accCongruent: 0.98, accIncongruent: 0.91 } };
    }
    case "stroop": {
      const n = r(690 - progress * 30 + noise * 60);
      const inc = r(n + 105 - progress * 15 + noise * 30);
      return { ...base, primaryMetric: "interference", accuracy: 0.94, medianRtMs: n,
        metrics: { accuracy: 0.94, rtCongruent: n - 35, rtNeutral: n, rtIncongruent: inc, interference: inc - n, facilitation: 35, errorsIncongruent: 2, timeouts: 0 } };
    }
    case "n-back": {
      const acc = Math.min(0.97, 0.8 + progress * 0.08 + noise * 0.06);
      return { ...base, primaryMetric: "accuracy", accuracy: acc, medianRtMs: r(640 + noise * 80),
        metrics: { accuracy: acc, hits: r(9 + progress * 2), misses: r(3 - progress * 2), falseAlarms: r(2 + noise * 2), correctRejections: 26, hitRate: 0.8, falseAlarmRate: 0.07, medianHitRt: r(640 + noise * 80), maxN: 2, meanN: 2 } };
    }
    case "go-no-go": {
      const rate = Math.max(0, 0.22 - progress * 0.06 + noise * 0.08);
      return { ...base, primaryMetric: "commissionRate", accuracy: 0.92, medianRtMs: r(395 + noise * 40),
        metrics: { accuracy: 0.92, commissions: r(rate * 15), commissionRate: Math.round(rate * 100) / 100, omissions: 1, omissionRate: 0.02, medianGoRt: r(395 + noise * 40), sdGoRt: 70, goProbability: 0.75 } };
    }
    case "memory-grid": {
      const span = Math.max(3, Math.round(5 + progress + noise * 1.6));
      return { ...base, primaryMetric: "span", accuracy: 0.84,
        metrics: { span, totalScore: span * (span - 1), correctTrials: span - 1, trials: (span - 1) * 2, itemAccuracy: 0.84, orderErrors: 3, itemErrors: 2 } };
    }
    default: {
      const sl = Math.round((24 - progress * 4 + noise * 6) * 10) / 10;
      return { ...base, primaryMetric: "slopeConjunction", accuracy: 0.93, medianRtMs: 900,
        metrics: { accuracy: 0.93, rtPresent: 820, rtAbsent: 1180, missRate: 0.06, slopeFeature: 3.1, slopeConjunction: sl, timeouts: 0, maxSetSize: 16 } };
    }
  }
}
