import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXERCISE_META, type ExerciseOptions } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseId, ExerciseResult } from "@/domain/types";
import { mulberry32 } from "@/lib/exercises/rng";
import { RECALL_SPECS, SPECS, run, runRecall } from "./helpers/simulate";

/**
 * SYNTHETIC demo dataset: 50 simulated accounts with exercise results, focus sessions and
 * distractions over the last four weeks, for demonstrations and screenshots only. Every exercise
 * session is generated and scored by the app's own engines; the answers come from simulated
 * participants who differ in error rate and response speed. No real person is behind any record.
 *
 * Skipped unless EXPORT_DEMO is set to the output file; the backend loads it with
 *   .venv/bin/python manage.py seed_demo --file <that file> [--reset]
 *
 *   EXPORT_DEMO=../neurofocus-backend/var/demo/demo_dataset.json npx vitest run tests/export-demo-dataset.test.ts
 */

const OUT = process.env.EXPORT_DEMO;
const USERS = 50;
const DAYS = 28;
const DOMAIN = "demo.neurofocus.test";
const GOALS = ["study", "deep-work", "less-scrolling", "attention-practice", "better-breaks"] as const;
const TRIGGERS = ["notification", "phone-urge", "social", "thought", "person", "noise", "boredom", "fatigue"] as const;
const FOCUS_GOALS = ["Učenje za ispit", "Čitanje literature", "Pisanje seminarskog rada", "Programiranje", "Priprema prezentacije", "Ponavljanje gradiva"];
/** How often each exercise is chosen (longer and harder tasks less often). */
const WEIGHT: Record<ExerciseId, number> = {
  stroop: 9, flanker: 8, "go-no-go": 8, "task-switching": 6, "sustained-attention": 5, "visual-search": 6,
  "n-back": 6, "memory-grid": 8, "sequence-recall": 6, "symbol-matching": 7, "rule-shift": 4, "pattern-recognition": 4,
};

type Rand = () => number;
const pick = <T,>(rand: Rand, xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
const between = (rand: Rand, a: number, b: number) => a + rand() * (b - a);

function uuid(rand: Rand) {
  const hex = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16));
  hex[12] = "4";
  hex[16] = "89ab"[Math.floor(rand() * 4)];
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

function weighted(rand: Rand): ExerciseId {
  const entries = Object.entries(WEIGHT) as [ExerciseId, number][];
  let r = rand() * entries.reduce((a, [, w]) => a + w, 0);
  for (const [id, w] of entries) if ((r -= w) < 0) return id;
  return "stroop";
}

/** Options exactly as the training screen records them: every option at its default. */
function defaultOptions(id: ExerciseId): ExerciseOptions {
  const meta = EXERCISE_META.find((m) => m.id === id)!;
  return Object.fromEntries((meta.options ?? []).map((o) => [o.id, o.default])) as ExerciseOptions;
}

/** Mostly beginner or intermediate at first; later on some advanced or adaptive sessions. */
function levelFor(id: ExerciseId, done: number, rand: Rand): DifficultyLevel {
  const levels = EXERCISE_META.find((m) => m.id === id)!.levels;
  const r = rand();
  if (done === 0) return r < 0.55 ? "beginner" : "intermediate";
  const want: DifficultyLevel = done < 3 ? (r < 0.7 ? "intermediate" : "beginner") : r < 0.45 ? "intermediate" : r < 0.75 ? "advanced" : "adaptive";
  return levels.includes(want) ? want : "intermediate";
}

function session(id: ExerciseId, level: DifficultyLevel, seed: number, errorRate: number, rtShift: number, rand: Rand): ExerciseResult {
  const meta = EXERCISE_META.find((m) => m.id === id)!;
  const variant = meta.variants ? pick(rand, meta.variants) : undefined;
  const options = defaultOptions(id);
  const recall = RECALL_SPECS.find((s) => s.id === id);
  if (recall) return runRecall(recall, level, options, seed, "typical", variant, { errorRate: errorRate - 0.12, rtShift: rtShift / 3 });
  const spec = SPECS.find((s) => s.id === id)!;
  return run(spec, level, options, seed, "typical", variant, { errorRate, rtShift });
}

function user(n: number, now: number) {
  const rand = mulberry32(20261124 + n * 7919);
  const key = `demo-${String(n).padStart(2, "0")}`;
  const errorRate = between(rand, 0.05, 0.24); // ~76–95 % correct
  const rtShift = Math.round(between(rand, -60, 170));
  const activeDays = 3 + Math.floor(rand() * 14);
  const days = [...new Set(Array.from({ length: activeDays }, () => Math.floor(rand() * DAYS)))].sort((a, b) => b - a); // days ago, oldest first
  const dayStart = (ago: number) => {
    const d = new Date(now - ago * 86_400_000);
    d.setUTCHours(0, 0, 0, 0);
    return d.getTime();
  };
  const firstDay = dayStart(days[0]);
  const done: Partial<Record<ExerciseId, number>> = {};
  const results: ExerciseResult[] = [];
  const focusSessions: Record<string, unknown>[] = [];
  const distractions: Record<string, unknown>[] = [];
  let seq = 0;

  for (const [d, ago] of days.entries()) {
    const progress = days.length > 1 ? d / (days.length - 1) : 0;
    let clock = dayStart(ago) + Math.round(between(rand, 8, 20) * 3_600_000) - 3_600_000; // local afternoon/evening (UTC+1)
    const count = 1 + Math.floor(rand() * 2.4);
    for (let k = 0; k < count; k++) {
      const id = weighted(rand);
      const level = levelFor(id, done[id] ?? 0, rand);
      done[id] = (done[id] ?? 0) + 1;
      // A mild practice effect on the simulated error rate; not a claim about real users.
      const r = session(id, level, 1000 + n * 1000 + seq++, errorRate * (1 - 0.2 * progress), rtShift, rand);
      const end = clock + r.durationMs;
      if (end > now - 60_000) break;
      results.push({ ...r, id: uuid(rand), sessionId: uuid(rand), startedAt: new Date(clock).toISOString(), completedAt: new Date(end).toISOString() });
      clock = end + Math.round(between(rand, 1, 6) * 60_000);
    }
    if (rand() < 0.45) {
      const planned = pick(rand, [15, 25, 25, 45]);
      const completed = rand() < 0.8;
      const focused = completed ? planned * 60 : Math.round(planned * 60 * between(rand, 0.3, 0.85));
      const start = clock + 10 * 60_000;
      if (start + focused * 1000 < now - 60_000) {
        const sid = uuid(rand);
        focusSessions.push({
          id: sid, goal: pick(rand, FOCUS_GOALS), plannedMinutes: planned, startedAt: new Date(start).toISOString(),
          endedAt: new Date(start + focused * 1000).toISOString(), focusedSeconds: focused,
          status: completed ? "completed" : "ended-early", rating: pick(rand, ["hard", "okay", "good", "good"]),
        });
        for (let i = Math.floor(rand() * 4); i > 0; i--) {
          const offset = Math.floor(rand() * focused);
          distractions.push({ id: uuid(rand), at: new Date(start + offset * 1000).toISOString(), trigger: pick(rand, TRIGGERS), kind: "interruption", sessionId: sid, offsetSeconds: offset });
        }
      }
    }
    if (rand() < 0.35) {
      distractions.push({
        id: uuid(rand), at: new Date(dayStart(ago) + Math.round(between(rand, 9, 22) * 3_600_000)).toISOString(), trigger: pick(rand, TRIGGERS), kind: "urge",
        outcome: rand() < 0.6 ? "resisted" : "gave-in", intensity: 1 + Math.floor(rand() * 5),
      });
    }
  }
  return {
    key,
    email: `${key}@${DOMAIN}`,
    name: `Demo ${String(n).padStart(2, "0")}`,
    goals: GOALS.filter(() => rand() < 0.4).slice(0, 3),
    joinedAt: new Date(firstDay - Math.round(between(rand, 1, 48)) * 3_600_000).toISOString(),
    onboardedAt: new Date(firstDay).toISOString(),
    researchConsent: rand() < 0.6,
    results,
    focusSessions,
    distractions: distractions.filter((x) => Date.parse(x.at as string) < now - 60_000),
  };
}

describe.skipIf(!OUT)("export the synthetic demo dataset", () => {
  it(`writes ${USERS} simulated accounts`, () => {
    const now = Date.parse(process.env.DEMO_NOW ?? new Date().toISOString());
    const users = Array.from({ length: USERS }, (_, i) => user(i + 1, now));
    const results = users.flatMap((u) => u.results);
    expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
    expect(new Set(results.map((r) => r.exerciseId)).size).toBe(12);
    writeFileSync(
      OUT!,
      JSON.stringify({ synthetic: true, description: "SINTETIČKI demo skup: 50 simuliranih naloga, nije stvarna osoba ni stvarni podaci.", generatedAt: new Date(now).toISOString(), users }) + "\n",
    );
  });
});
