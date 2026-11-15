import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TASK_VERSIONS, configKey } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseResult, TrialRecord } from "@/domain/types";
import { type Trial, recordTrial, trialAccuracy } from "@/lib/exercises/engine";
import { mulberry32 } from "@/lib/exercises/rng";
import { STROOP_COLORS, stroop } from "@/lib/exercises/stroop";

/**
 * Exports complete Stroop results (trials + the frontend's own scoring) as golden
 * fixtures for the Django backend, which re-scores them and must agree exactly.
 *
 * Skipped unless EXPORT_GOLDEN is set to an output path:
 *   EXPORT_GOLDEN=../neurofocus-backend/tests/fixtures/stroop_golden.json npx vitest run tests/export-golden-fixtures.test.ts
 */

const OUT = process.env.EXPORT_GOLDEN;
const LEVELS: DifficultyLevel[] = ["beginner", "intermediate", "advanced", "adaptive"];
const SEEDS = [11, 2026, 90210];

function uuid(rand: () => number) {
  const hex = Array.from({ length: 32 }, () => Math.floor(rand() * 16).toString(16));
  hex[12] = "4";
  hex[16] = "89ab"[Math.floor(rand() * 4)];
  const s = hex.join("");
  return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
}

/** Simulated participant: errors pick another real colour, plus anticipations and (timed) deadline misses. */
function participant(seed: number, deadlineMs: number) {
  const rand = mulberry32(seed * 13 + 5);
  return (t: Trial): { response: string | null; rt: number | null } => {
    const r = rand();
    const rt = 380 + Math.round(rand() * 420) + (t.condition === "incongruent" ? 110 : t.condition === "congruent" ? -30 : 0);
    if (r < 0.03) return { response: t.expected, rt: 60 + Math.round(rand() * 80) }; // anticipation
    if (r < 0.08) return { response: null, rt: null }; // no response
    if (r < 0.16) {
      const palette = STROOP_COLORS.slice(0, (t.data.colors as number) ?? 4).filter((c) => c !== t.expected);
      return { response: palette[Math.floor(rand() * palette.length)], rt };
    }
    if (deadlineMs && rt > deadlineMs) return { response: null, rt: null };
    return { response: t.expected, rt: rand() < 0.1 && deadlineMs ? deadlineMs + 100 : rt };
  };
}

function run(level: DifficultyLevel, timed: boolean, seed: number): ExerciseResult {
  const options = timed ? { timed: true } : {};
  const params = stroop.params(level, undefined, options);
  const session = stroop.session(params, seed);
  const answer = participant(seed, params.deadlineMs);
  const history: TrialRecord[] = [];
  for (let i = 0; i < 500; i++) {
    const t = session.next({ history, elapsedMs: i * 1100 });
    if (!t) break;
    let { response, rt } = answer(t);
    if (params.deadlineMs && rt !== null && rt > params.deadlineMs) [response, rt] = [null, null];
    history.push(recordTrial(t, history.length, response, rt, "keyboard"));
  }
  const scored = stroop.score(history, params);
  const rand = mulberry32(seed + level.length * 1000 + (timed ? 7 : 0));
  const start = Date.UTC(2026, 10, 1, 9, 0, 0) + seed * 60_000;
  return {
    id: uuid(rand),
    schemaVersion: 3,
    taskVersion: TASK_VERSIONS.stroop,
    source: "user",
    exerciseId: "stroop",
    sessionId: uuid(rand),
    difficulty: { level, params, options: timed ? { timed: true } : {} },
    configKey: configKey("stroop", level, undefined, options),
    seed,
    startedAt: new Date(start).toISOString(),
    completedAt: new Date(start + history.length * 1100).toISOString(),
    durationMs: history.length * 1100,
    interruptions: 0,
    trials: history,
    metrics: scored.metrics,
    primaryMetric: scored.primaryMetric,
    accuracy: trialAccuracy(history),
    medianRtMs: scored.medianRtMs,
  };
}

describe.skipIf(!OUT)("export golden fixtures for the backend", () => {
  it("writes Stroop results", () => {
    const results = LEVELS.flatMap((level) => [false, true].flatMap((timed) => SEEDS.map((seed) => run(level, timed, seed))));
    expect(results.length).toBe(LEVELS.length * 2 * SEEDS.length);
    writeFileSync(OUT!, JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: "stroop", results }, null, 1) + "\n");
  });
});
