import { writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { TASK_VERSIONS, configKey } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseResult, TrialRecord } from "@/domain/types";
import { type Trial, recordTrial, trialAccuracy } from "@/lib/exercises/engine";
import { mulberry32 } from "@/lib/exercises/rng";
import type { DiscreteLogic } from "@/lib/exercises/engine";
import { flanker } from "@/lib/exercises/flanker";
import { goNoGo } from "@/lib/exercises/go-no-go";
import { nBack } from "@/lib/exercises/n-back";
import { sustainedAttention } from "@/lib/exercises/sustained-attention";
import { taskSwitching } from "@/lib/exercises/task-switching";
import { visualSearch } from "@/lib/exercises/visual-search";
import { STROOP_COLORS, stroop } from "@/lib/exercises/stroop";

/**
 * Exports complete results (trials + the frontend's own scoring) as golden
 * fixtures for the Django backend, which re-scores them and must agree exactly.
 * One file per exercise: <dir>/<exerciseId>_golden.json.
 *
 * Skipped unless EXPORT_GOLDEN is set to the output directory:
 *   EXPORT_GOLDEN=../neurofocus-backend/tests/fixtures npx vitest run tests/export-golden-fixtures.test.ts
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

interface Spec {
  id: "stroop" | "flanker" | "go-no-go" | "task-switching" | "sustained-attention" | "visual-search" | "n-back";
  /** Levels the exercise offers (default: all four). */
  levels?: DifficultyLevel[];
  logic: DiscreteLogic<never, unknown>;
  /** Option sets to export for every level. */
  optionSets: Record<string, boolean>[];
  /** Variants to export (undefined = the exercise has none). */
  variants?: string[];
  /** Plausible wrong answers for a trial (only real response keys); empty = the wrong answer is no response. */
  wrong: (t: Trial) => string[];
  /** Response deadline in ms (0 = none). */
  deadline: (params: Record<string, unknown>) => number;
  /** Extra adaptive runs with these error profiles, so step changes in both directions are covered. */
  adaptiveProfiles?: Profile[];
  /** Extra runs at fixed levels, for metrics that only appear with many errors. */
  extraRuns?: { level: DifficultyLevel; profile: Profile }[];
}

/** Error rate as a function of trial index. "typical" (~84 % correct) is the default for every run. */
type Profile = "typical" | "skilled" | "fading" | "late-fading";
const ERROR_RATE: Record<Profile, (i: number) => number> = {
  typical: () => 0.16,
  skilled: () => 0.03,
  fading: (i) => (i < 30 ? 0.03 : 0.45),
  /** Near-perfect for two 16-trial blocks, then poor: the adaptive step goes up twice, then back down. */
  "late-fading": (i) => (i < 32 ? 0.01 : 0.5),
};

const SPECS: Spec[] = [
  {
    id: "stroop",
    logic: stroop as never,
    optionSets: [{}, { timed: true }],
    wrong: (t) => STROOP_COLORS.slice(0, (t.data.colors as number) ?? 4).filter((c) => c !== t.expected),
    deadline: (p) => p.deadlineMs as number,
  },
  {
    id: "flanker",
    logic: flanker as never,
    optionSets: [{}],
    wrong: (t) => [t.expected === "left" ? "right" : "left"],
    deadline: () => 2000,
    adaptiveProfiles: ["skilled", "fading"],
  },
  {
    id: "go-no-go",
    logic: goNoGo as never,
    optionSets: [{}],
    variants: ["shapes", "letters"],
    // Detection: the only key is "go". A wrong answer is a press on no-go, or no press on go.
    wrong: (t) => (t.expected === null ? ["go"] : []),
    deadline: () => 800,
    adaptiveProfiles: ["skilled", "fading"],
  },
  {
    id: "task-switching",
    logic: taskSwitching as never,
    optionSets: [{}],
    wrong: (t) => [t.expected === "left" ? "right" : "left"],
    deadline: () => 3000,
    adaptiveProfiles: ["skilled", "fading", "late-fading"],
  },
  {
    id: "sustained-attention",
    logic: sustainedAttention as never,
    levels: ["beginner", "intermediate", "advanced"],
    optionSets: [{}],
    wrong: (t) => (t.expected === null ? ["go"] : []),
    deadline: (p) => (p.digitMs as number) + (p.maskMs as number),
    // Enough commission errors for the conditional preErrorRt / preCorrectRt metrics.
    extraRuns: [{ level: "intermediate", profile: "fading" }, { level: "advanced", profile: "fading" }],
  },
  {
    id: "visual-search",
    logic: visualSearch as never,
    optionSets: [{}],
    wrong: (t) => [t.expected === "present" ? "absent" : "present"],
    deadline: () => 6000,
    adaptiveProfiles: ["skilled", "fading", "late-fading"],
  },
  {
    id: "n-back",
    logic: nBack as never,
    optionSets: [{}],
    variants: ["position", "symbol"],
    // Detection: "match" is the only key. Wrong = a press on a non-target (or filler), or no press on a target.
    wrong: (t) => (t.expected === null ? ["match"] : []),
    deadline: (p) => p.soaMs as number,
    adaptiveProfiles: ["skilled", "fading", "late-fading"],
  },
];

/** Simulated participant: errors pick another real response, plus anticipations and deadline misses. */
function participant(spec: Spec, seed: number, deadlineMs: number, profile: Profile = "typical") {
  const rand = mulberry32(seed * 13 + 5);
  let i = 0;
  return (t: Trial): { response: string | null; rt: number | null } => {
    const scale = ERROR_RATE[profile](i++) / 0.16;
    const r = rand() / scale;
    const rt = 380 + Math.round(rand() * 420) + (t.condition === "incongruent" ? 110 : t.condition === "congruent" ? -30 : 0);
    if (r < 0.03) return { response: t.expected, rt: 60 + Math.round(rand() * 80) }; // anticipation
    if (r < 0.08) return { response: null, rt: null }; // no response
    if (r < 0.16) {
      const options = spec.wrong(t);
      if (!options.length) return { response: null, rt: null };
      return { response: options[Math.floor(rand() * options.length)], rt };
    }
    if (deadlineMs && rt > deadlineMs) return { response: null, rt: null };
    return { response: t.expected, rt: rand() < 0.1 && deadlineMs ? deadlineMs + 100 : rt };
  };
}

function run(
  spec: Spec,
  level: DifficultyLevel,
  options: Record<string, boolean>,
  seed: number,
  profile: Profile = "typical",
  variant?: string,
): ExerciseResult {
  const timed = !!options.timed;
  const logic = spec.logic as unknown as DiscreteLogic<Record<string, never>, unknown>;
  const params = logic.params(level, variant, options);
  const session = logic.session(params, seed);
  const deadlineMs = spec.deadline(params);
  const answer = participant(spec, seed, deadlineMs, profile);
  const history: TrialRecord[] = [];
  for (let i = 0; i < 500; i++) {
    const t = session.next({ history, elapsedMs: i * 1100 });
    if (!t) break;
    let { response, rt } = answer(t);
    if (deadlineMs && rt !== null && rt > deadlineMs) [response, rt] = [null, null];
    history.push(recordTrial(t, history.length, response, rt, "keyboard"));
  }
  const scored = logic.score(history, params);
  const rand = mulberry32(seed + level.length * 1000 + (timed ? 7 : 0) + (spec.id === "stroop" ? 0 : 500) + (profile === "typical" ? 0 : profile === "skilled" ? 50 : profile === "fading" ? 60 : 80) + (variant === "letters" ? 70 : 0) + (spec.id === "go-no-go" ? 300 : 0) + (spec.id === "task-switching" ? 400 : 0) + (spec.id === "sustained-attention" ? 600 : 0) + (spec.id === "visual-search" ? 700 : 0) + (spec.id === "n-back" ? 800 : 0) + (variant === "symbol" ? 90 : 0));
  const start = Date.UTC(2026, 10, 1, 9, 0, 0) + seed * 60_000;
  return {
    id: uuid(rand),
    schemaVersion: 3,
    taskVersion: TASK_VERSIONS[spec.id],
    source: "user",
    exerciseId: spec.id,
    sessionId: uuid(rand),
    difficulty: { level, params, options: timed ? { timed: true } : {} },
    ...(variant ? { variant } : {}),
    configKey: configKey(spec.id, level, variant, options),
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
  for (const spec of SPECS) {
    it(`writes ${spec.id} results`, () => {
      const variants = spec.variants ?? [undefined];
      const levels = spec.levels ?? LEVELS;
      const extra = spec.extraRuns ?? [];
      const results = [
        ...variants.flatMap((variant) =>
          levels.flatMap((level) => spec.optionSets.flatMap((options) => SEEDS.map((seed) => run(spec, level, options, seed, "typical", variant)))),
        ),
        ...(spec.adaptiveProfiles ?? []).flatMap((profile) => SEEDS.map((seed) => run(spec, "adaptive", {}, seed, profile, variants[0]))),
        ...extra.flatMap(({ level, profile }) => SEEDS.map((seed) => run(spec, level, {}, seed, profile, variants[0]))),
      ];
      expect(results.length).toBe(
        variants.length * levels.length * spec.optionSets.length * SEEDS.length + ((spec.adaptiveProfiles?.length ?? 0) + extra.length) * SEEDS.length,
      );
      writeFileSync(
        `${OUT}/${spec.id}_golden.json`,
        JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: spec.id, results }, null, 1) + "\n",
      );
    });
  }
});
