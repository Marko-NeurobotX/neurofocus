import type { DifficultyLevel, EvidenceClass, ExerciseCategory, ExerciseId, ParamValue } from "./types";

/**
 * Structural facts about each exercise. Labels and explanations live in i18n;
 * task logic lives in src/lib/exercises.
 */
export interface ExerciseOption {
  id: "timed" | "speed" | "shapeOnly";
  kind: "toggle" | "choice";
  choices?: string[];
  default: string | boolean;
}

export interface ExerciseMeta {
  id: ExerciseId;
  category: ExerciseCategory;
  evidence: EvidenceClass;
  minutes: number;
  levels: DifficultyLevel[];
  variants?: string[];
  options?: ExerciseOption[];
  /** Whether colour is intrinsic to the task (no pattern substitute). */
  colorIntrinsic?: boolean;
  /** Uses the "patterns instead of colours" preference. */
  usesTones?: boolean;
  references: string[];
}

const ALL: DifficultyLevel[] = ["beginner", "intermediate", "advanced", "adaptive"];
const FIXED: DifficultyLevel[] = ["beginner", "intermediate", "advanced"];

export const CATEGORIES: ExerciseCategory[] = ["attention", "memory", "control", "speed"];

export const EXERCISE_META: ExerciseMeta[] = [
  { id: "stroop", category: "attention", evidence: "established", minutes: 3, levels: ALL, colorIntrinsic: true,
    options: [{ id: "timed", kind: "toggle", default: false }], references: ["stroop1935", "macleod1991", "diamond2013"] },
  { id: "visual-search", category: "attention", evidence: "established", minutes: 4, levels: ALL, usesTones: true,
    references: ["treisman1980", "wolfe1994"] },
  { id: "sustained-attention", category: "attention", evidence: "established", minutes: 3, levels: FIXED,
    references: ["robertson1997", "mackworth1948", "rosvold1956"] },
  { id: "memory-grid", category: "memory", evidence: "established", minutes: 4, levels: ALL,
    variants: ["forward", "reverse", "pattern"],
    options: [{ id: "speed", kind: "choice", choices: ["slow", "standard", "fast"], default: "standard" }],
    references: ["kessels2000", "berch1998"] },
  { id: "n-back", category: "memory", evidence: "established", minutes: 4, levels: ALL, variants: ["position", "symbol"],
    references: ["kirchner1958", "owen2005", "kane2007", "jaeggi2008", "melby2016"] },
  { id: "sequence-recall", category: "memory", evidence: "inspired", minutes: 4, levels: ALL, usesTones: true,
    references: ["kessels2000", "berch1998"] },
  { id: "go-no-go", category: "control", evidence: "established", minutes: 3, levels: ALL, variants: ["shapes", "letters"],
    references: ["verbruggen2008", "wessel2018", "diamond2013"] },
  { id: "task-switching", category: "control", evidence: "established", minutes: 4, levels: ALL,
    references: ["rogers1995", "meiran1996", "monsell2003", "kiesel2010"] },
  { id: "flanker", category: "control", evidence: "established", minutes: 3, levels: ALL,
    references: ["eriksen1974", "diamond2013"] },
  { id: "symbol-matching", category: "speed", evidence: "inspired", minutes: 2, levels: ALL, usesTones: true,
    options: [{ id: "shapeOnly", kind: "toggle", default: false }], references: ["salthouse1996"] },
  { id: "rule-shift", category: "speed", evidence: "inspired", minutes: 4, levels: FIXED, usesTones: true,
    references: ["berg1948", "miyake2000", "diamond2013"] },
  { id: "pattern-recognition", category: "speed", evidence: "exploratory", minutes: 5, levels: ALL, usesTones: true,
    references: ["carpenter1990"] },
];

const metaById = new Map(EXERCISE_META.map((m) => [m.id, m]));
export function getExerciseMeta(id: ExerciseId): ExerciseMeta {
  return metaById.get(id)!;
}
export function isExerciseId(value: string): value is ExerciseId {
  return metaById.has(value as ExerciseId);
}
export function exerciseHref(id: ExerciseId) {
  return `/training/${id}`;
}

export type ExerciseOptions = { timed?: boolean; speed?: string; shapeOnly?: boolean; tones?: "color" | "pattern" };

/** Stable key: only results with identical keys are compared with each other. */
export function configKey(id: ExerciseId, level: DifficultyLevel, variant: string | undefined, options: ExerciseOptions) {
  const opts = Object.entries(options)
    .filter(([, v]) => v !== undefined && v !== false && v !== "standard" && v !== "color")
    .map(([k, v]) => `${k}=${v}`)
    .sort()
    .join(",");
  return [id, variant ?? "default", level, opts || "-"].join("|");
}

/**
 * Version of each task's generation and scoring code. Bump an exercise's
 * number whenever a change could alter trials or scores for the same seed and
 * configuration, and record why in docs/research-framework.md. Results keep the
 * version they were recorded with.
 */
export const TASK_VERSIONS: Record<ExerciseId, number> = {
  stroop: 1,
  "visual-search": 1,
  "sustained-attention": 1,
  "memory-grid": 1,
  "n-back": 1,
  "sequence-recall": 1,
  "go-no-go": 1,
  "task-switching": 1,
  flanker: 1,
  "symbol-matching": 1,
  "rule-shift": 1,
  "pattern-recognition": 1,
};

/** Parses the options segment of a config key back into option values. */
export function optionsFromConfigKey(key: string): Record<string, ParamValue> {
  const segment = key.split("|")[3];
  if (!segment || segment === "-") return {};
  return Object.fromEntries(
    segment.split(",").map((kv) => {
      const [k, v] = kv.split("=");
      return [k, v === "true" ? true : v === "false" ? false : v];
    }),
  );
}

/** User-chosen options of an earlier result. The tones option follows the current preference, not history. */
export function restoreOptions(r: { difficulty: { options?: Record<string, ParamValue> }; configKey: string }): ExerciseOptions {
  const stored = r.difficulty.options ?? optionsFromConfigKey(r.configKey);
  const out: ExerciseOptions = {};
  if (typeof stored.timed === "boolean") out.timed = stored.timed;
  if (typeof stored.shapeOnly === "boolean") out.shapeOnly = stored.shapeOnly;
  if (typeof stored.speed === "string") out.speed = stored.speed;
  return out;
}
