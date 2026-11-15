import { readFileSync, writeFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { EXERCISE_META, type ExerciseOptions, TASK_VERSIONS, configKey } from "@/domain/exercises";
import { LOGIC } from "@/lib/exercises/registry";
import type { DifficultyLevel, ExerciseId, ExerciseResult, TrialRecord } from "@/domain/types";
import { migrateResultV2toV3 } from "@/data/migrations";
import { type Trial, recordTrial, trialAccuracy } from "@/lib/exercises/engine";
import { mulberry32 } from "@/lib/exercises/rng";
import type { DiscreteLogic } from "@/lib/exercises/engine";
import { flanker } from "@/lib/exercises/flanker";
import { goNoGo } from "@/lib/exercises/go-no-go";
import { nBack } from "@/lib/exercises/n-back";
import { patternRecognition } from "@/lib/exercises/pattern-recognition";
import { type RecallLogic, expectedResponse, memoryGrid, recallRecord, sequenceRecall } from "@/lib/exercises/recall";
import { ruleShift } from "@/lib/exercises/rule-shift";
import { symbolMatching } from "@/lib/exercises/symbol-matching";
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
  id: ExerciseId;
  /** Levels the exercise offers (default: all four). */
  levels?: DifficultyLevel[];
  logic: DiscreteLogic<never, unknown>;
  /** Option sets to export for every level (recorded as difficulty.options, as the app does). */
  optionSets: ExerciseOptions[];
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
  /** No response window: the app always records a response, so a simulated omission becomes an error. */
  untimed?: boolean;
  /** Active session time before trial i (only fixed-duration sessions read it). Default i × 1100 ms. */
  clock?: (history: TrialRecord[]) => number;
}

/** Extra id salt for exercises added after the first seven, so their fixture ids stay unique. */
const SALT: Partial<Record<ExerciseId, number>> = { "symbol-matching": 900, "rule-shift": 1000, "pattern-recognition": 1100 };

/** Error rate as a function of trial index. "typical" (~84 % correct) is the default for every run. */
type Profile = "typical" | "skilled" | "fading" | "late-fading" | "poor";
const ERROR_RATE: Record<Profile, (i: number) => number> = {
  typical: () => 0.16,
  skilled: () => 0.03,
  fading: (i) => (i < 30 ? 0.03 : 0.45),
  /** Near-perfect for two 16-trial blocks, then poor: the adaptive step goes up twice, then back down. */
  "late-fading": (i) => (i < 32 ? 0.01 : 0.5),
  /** Mostly wrong from the start: no completed rule at all in Rule Shift. */
  poor: () => 0.8,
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
  {
    id: "symbol-matching",
    logic: symbolMatching as never,
    optionSets: [{ shapeOnly: false }, { shapeOnly: true }, { shapeOnly: false, tones: "pattern" }],
    wrong: (t) => [t.expected === "same" ? "different" : "same"],
    deadline: () => 0,
    untimed: true,
    // 900 ms "ready", then each trial's response time plus the 150 ms interval.
    clock: (h) => 900 + h.reduce((a, r) => a + (r.rtMs ?? 0) + 150, 0),
    adaptiveProfiles: ["skilled", "fading", "late-fading"],
  },
  {
    id: "rule-shift",
    logic: ruleShift as never,
    levels: ["beginner", "intermediate", "advanced"],
    optionSets: [{}, { tones: "pattern" }],
    wrong: (t) => ["0", "1", "2", "3"].filter((k) => k !== t.expected),
    deadline: () => 0,
    untimed: true,
    // Many errors: few categories, more perseveration; near-perfect: every category.
    extraRuns: [{ level: "intermediate", profile: "fading" }, { level: "advanced", profile: "skilled" }, { level: "beginner", profile: "poor" }],
  },
  {
    id: "pattern-recognition",
    logic: patternRecognition as never,
    optionSets: [{}, { tones: "pattern" }],
    wrong: (t) => Array.from({ length: t.data.options as number }, (_, k) => String(k)).filter((k) => k !== t.expected),
    deadline: () => 60_000,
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
    if (r < 0.08 && !spec.untimed) return { response: null, rt: null }; // no response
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
  options: ExerciseOptions,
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
    const t = session.next({ history, elapsedMs: spec.clock ? spec.clock(history) : i * 1100 });
    if (!t) break;
    let { response, rt } = answer(t);
    if (deadlineMs && rt !== null && rt > deadlineMs) [response, rt] = [null, null];
    // Fixed-duration sessions: a response that would come after the time limit is never recorded.
    if (spec.clock && session.timeLimitMs && spec.clock(history) + (rt ?? 0) > session.timeLimitMs) break;
    history.push(recordTrial(t, history.length, response, rt, "keyboard"));
  }
  const scored = logic.score(history, params);
  const rand = mulberry32(seed + level.length * 1000 + (timed ? 7 : 0) + (spec.id === "stroop" ? 0 : 500) + (profile === "typical" ? 0 : profile === "skilled" ? 50 : profile === "fading" ? 60 : profile === "poor" ? 90 : 80) + (variant === "letters" ? 70 : 0) + (spec.id === "go-no-go" ? 300 : 0) + (spec.id === "task-switching" ? 400 : 0) + (spec.id === "sustained-attention" ? 600 : 0) + (spec.id === "visual-search" ? 700 : 0) + (spec.id === "n-back" ? 800 : 0) + (variant === "symbol" ? 90 : 0) + (SALT[spec.id] ?? 0) + (options.shapeOnly ? 11 : 0) + (options.tones ? 13 : 0));
  const start = Date.UTC(2026, 10, 1, 9, 0, 0) + seed * 60_000;
  return {
    id: uuid(rand),
    schemaVersion: 3,
    taskVersion: TASK_VERSIONS[spec.id],
    source: "user",
    exerciseId: spec.id,
    sessionId: uuid(rand),
    difficulty: { level, params, options: { ...options } },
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

function fnv1a(text: string) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h;
}

/** Span tasks: P(error) grows with length above the start; "fading" fails from trial 7 on, "poor" almost always. */
type RecallProfile = "typical" | "skilled" | "fading" | "poor";
const RECALL_ERROR: Record<RecallProfile, (length: number, start: number, i: number) => number> = {
  typical: (len, start) => 0.08 + 0.17 * (len - start),
  skilled: (len, start) => 0.02 + 0.08 * (len - start),
  fading: (_len, _start, i) => (i < 7 ? 0.02 : 0.7),
  poor: () => 0.9,
};

interface RecallSpec {
  id: "memory-grid" | "sequence-recall";
  logic: RecallLogic;
  variants?: string[];
  optionSets: ExerciseOptions[];
  /** Extra runs (first variant, first option set). */
  extraRuns: { level: DifficultyLevel; profile: RecallProfile }[];
}

const RECALL_SPECS: RecallSpec[] = [
  {
    id: "memory-grid",
    logic: memoryGrid,
    variants: ["forward", "reverse", "pattern"],
    optionSets: [{ speed: "standard" }, { speed: "slow" }, { speed: "fast" }],
    extraRuns: [
      { level: "adaptive", profile: "skilled" },
      { level: "adaptive", profile: "fading" },
      { level: "beginner", profile: "poor" },
    ],
  },
  {
    id: "sequence-recall",
    logic: sequenceRecall,
    optionSets: [{}, { tones: "pattern" }],
    extraRuns: [
      { level: "adaptive", profile: "skilled" },
      { level: "adaptive", profile: "fading" },
      { level: "beginner", profile: "poor" },
    ],
  },
];

function runRecall(spec: RecallSpec, level: DifficultyLevel, options: ExerciseOptions, seed: number, profile: RecallProfile, variant?: string): ExerciseResult {
  const p = spec.logic.params(level, variant, options);
  const rand = mulberry32(seed * 17 + 3 + (profile === "typical" ? 0 : profile.length * 31));
  const history: TrialRecord[] = [];
  let durationMs = 0;
  for (let i = 0; i < 60; i++) {
    const t = spec.logic.next(history, p, seed);
    if (!t) break;
    const expected = expectedResponse(t);
    let response = [...expected];
    if (rand() < Math.min(0.95, Math.max(0, RECALL_ERROR[profile](t.length, p.startLength, i)))) {
      const k = Math.floor(rand() * response.length);
      if (t.order !== "any" && response.length > 1 && rand() < 0.5) {
        // Order error: two neighbours swapped (the same items, wrong positions).
        const j = k === response.length - 1 ? k - 1 : k + 1;
        [response[k], response[j]] = [response[j], response[k]];
      } else {
        // Item error: one item that was not presented at that position (never a repeat in the pattern variant).
        const others = Array.from({ length: p.pool }, (_, x) => x).filter((x) => x !== response[k] && (t.order !== "any" || !response.includes(x)));
        response[k] = others[Math.floor(rand() * others.length)];
      }
    }
    if (t.order === "any") response = response.toSorted(() => rand() - 0.5);
    const rt = 650 * t.length + Math.round(rand() * 900);
    durationMs += rt + t.length * (t.itemMs + t.gapMs) + 1200;
    history.push(recallRecord(t, response, rt + rand(), rand() < 0.5 ? "mouse" : "touch"));
  }
  const scored = spec.logic.score(history, p);
  const ids = mulberry32(fnv1a(`${spec.id}|${variant}|${level}|${JSON.stringify(options)}|${profile}|${seed}`));
  const start = Date.UTC(2026, 10, 2, 9, 0, 0) + seed * 60_000;
  return {
    id: uuid(ids),
    schemaVersion: 3,
    taskVersion: TASK_VERSIONS[spec.id],
    source: "user",
    exerciseId: spec.id,
    sessionId: uuid(ids),
    difficulty: { level, params: p, options: { ...options } },
    ...(variant ? { variant } : {}),
    configKey: configKey(spec.id, level, variant, options),
    seed,
    startedAt: new Date(start).toISOString(),
    completedAt: new Date(start + durationMs).toISOString(),
    durationMs,
    interruptions: 0,
    trials: history,
    metrics: scored.metrics,
    primaryMetric: scored.primaryMetric,
    accuracy: trialAccuracy(history),
    ...(scored.medianRtMs !== undefined ? { medianRtMs: scored.medianRtMs } : {}),
  };
}

describe.skipIf(!OUT)("export golden fixtures for the span tasks", () => {
  for (const spec of RECALL_SPECS) {
    it(`writes ${spec.id} results`, () => {
      const variants = spec.variants ?? [undefined];
      const results = [
        ...variants.flatMap((variant) => LEVELS.flatMap((level) => SEEDS.map((seed) => runRecall(spec, level, spec.optionSets[0], seed, "typical", variant)))),
        // Other option sets: at every level for the first variant.
        ...spec.optionSets.slice(1).flatMap((options) => LEVELS.flatMap((level) => SEEDS.map((seed) => runRecall(spec, level, options, seed, "typical", variants[0])))),
        ...spec.extraRuns.flatMap(({ level, profile }) => SEEDS.map((seed) => runRecall(spec, level, spec.optionSets[0], seed, profile, variants[0]))),
      ];
      expect(new Set(results.map((r) => r.id)).size).toBe(results.length);
      writeFileSync(
        `${OUT}/${spec.id}_golden.json`,
        JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: spec.id, results }, null, 1) + "\n",
      );
    });
  }
});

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

/**
 * Results recorded before schema 3 (phase 2) and migrated on this device, as "Prenesi na nalog" uploads them:
 * one golden result per configuration, stripped to the v2 shape, then migrated by the app's own code.
 * Written to <dir>/<exerciseId>_from_v2.json; the backend must verify them like new results.
 */
const FROM_V2: ExerciseId[] = ["memory-grid", "sequence-recall", "symbol-matching", "rule-shift", "pattern-recognition"];

/** Copy without the given keys (key order kept). */
const drop = (o: object, keys: string[]) => Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));

function asMigratedFromV2(r: ExerciseResult): ExerciseResult {
  const v2 = {
    ...drop(r, ["taskVersion", "context"]),
    schemaVersion: 2 as const,
    difficulty: { level: r.difficulty.level, params: r.difficulty.params },
    trials: r.trials.map((t) => drop(t, ["responseMode", "scored", "outcome", "stimulusData"])),
  };
  return migrateResultV2toV3(v2 as never, (id) => id);
}

describe.skipIf(!OUT)("export results migrated from schema 2", () => {
  for (const id of FROM_V2) {
    it(`writes ${id} results as migrated from v2`, () => {
      const golden = JSON.parse(readFileSync(`${OUT}/${id}_golden.json`, "utf8")).results as ExerciseResult[];
      const one = [...new Map(golden.map((r) => [r.configKey, r])).values()];
      const results = one.map(asMigratedFromV2);
      expect(results.every((r) => r.schemaVersion === 3 && r.taskVersion === 1)).toBe(true);
      writeFileSync(`${OUT}/${id}_from_v2.json`, JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", exercise: id, results }, null, 1) + "\n");
    });
  }
});

/**
 * Every configuration the training screen can submit: level × variant × each option value,
 * plus tones = "pattern" for exercises that draw tones (the "uzorci umjesto boja" preference).
 * Options are recorded as the screen records them: defaults included. The backend must accept all.
 */
describe.skipIf(!OUT)("export every submittable configuration", () => {
  it("writes configurations.json", () => {
    const rows = EXERCISE_META.flatMap((meta) => {
      let optionSets: ExerciseOptions[] = [Object.fromEntries((meta.options ?? []).map((o) => [o.id, o.default]))];
      for (const o of meta.options ?? []) {
        const values = o.kind === "toggle" ? [false, true] : (o.choices ?? []);
        optionSets = optionSets.flatMap((set) => values.map((v) => ({ ...set, [o.id]: v })));
      }
      if (meta.usesTones) optionSets = optionSets.flatMap((set) => [set, { ...set, tones: "pattern" as const }]);
      const variants = meta.variants ?? [undefined];
      return meta.levels.flatMap((level) =>
        variants.flatMap((variant) =>
          optionSets.map((options) => ({
            exerciseId: meta.id,
            taskVersion: TASK_VERSIONS[meta.id],
            level,
            ...(variant ? { variant } : {}),
            params: LOGIC[meta.id].params(level, variant, options),
            options,
            configKey: configKey(meta.id, level, variant, options),
          })),
        ),
      );
    });
    expect(new Set(rows.map((r) => r.exerciseId)).size).toBe(12);
    writeFileSync(`${OUT}/configurations.json`, JSON.stringify({ generatedBy: "tests/export-golden-fixtures.test.ts", configurations: rows }, null, 1) + "\n");
  });
});
