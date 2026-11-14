import type { AppData } from "@/domain/types";

/**
 * Structural checks for data read from storage or received from an API.
 * Deliberately shallow: enough to refuse obviously broken data before it is
 * merged or overwritten, without adding a schema dependency.
 */

const isObject = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isRecordArray = (x: unknown) => Array.isArray(x) && x.every((r) => isObject(r) && typeof r.id === "string");

export function describeAppDataProblem(x: unknown): string | null {
  if (!isObject(x)) return "root is not an object";
  if (x.profile !== undefined && !isObject(x.profile)) return "profile is not an object";
  if (x.preferences !== undefined && !isObject(x.preferences)) return "preferences is not an object";
  for (const key of ["sessions", "distractions", "exerciseResults", "programRuns"] as const) {
    if (x[key] !== undefined && !isRecordArray(x[key])) return `${key} is not a list of records`;
  }
  return null;
}

export function isAppDataShape(x: unknown): x is Partial<AppData> {
  return describeAppDataProblem(x) === null;
}

const ISO_UTC = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d{1,3})?Z$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const OUTCOMES: Record<string, string[]> = {
  choice: ["correct", "incorrect", "timeout"],
  detection: ["hit", "miss", "false-alarm", "correct-rejection", "incorrect"],
  recall: ["correct", "incorrect"],
};

/**
 * Contract check for a schema-3 exercise result (what a POST /exercise-results
 * body must satisfy). Returns a list of problems; empty means valid.
 */
export function validateExerciseResult(r: unknown, opts: { requireUuid?: boolean } = {}): string[] {
  const p: string[] = [];
  if (!isObject(r)) return ["result is not an object"];
  const x = r as Record<string, unknown>;
  if (x.schemaVersion !== 3) p.push("schemaVersion must be 3");
  if (typeof x.taskVersion !== "number") p.push("taskVersion missing");
  for (const k of ["id", "sessionId"]) {
    if (typeof x[k] !== "string") p.push(`${k} missing`);
    else if (opts.requireUuid && !UUID.test(x[k] as string)) p.push(`${k} is not a UUID`);
  }
  for (const k of ["startedAt", "completedAt"]) {
    if (typeof x[k] !== "string" || !ISO_UTC.test(x[k] as string)) p.push(`${k} is not an ISO-8601 UTC timestamp`);
  }
  if (typeof x.startedAt === "string" && typeof x.completedAt === "string" && x.completedAt < x.startedAt) p.push("completedAt is before startedAt");
  const d = x.difficulty as Record<string, unknown> | undefined;
  if (!isObject(d) || typeof d.level !== "string" || !isObject(d.params) || !isObject(d.options)) p.push("difficulty must have level, params and options");
  if (typeof x.configKey !== "string" || x.configKey.split("|").length !== 4) p.push("configKey malformed");
  if (typeof x.accuracy !== "number" || x.accuracy < 0 || x.accuracy > 1) p.push("accuracy must be 0–1");
  if (!isObject(x.metrics) || typeof (x.metrics as Record<string, unknown>)[x.primaryMetric as string] !== "number") p.push("primary metric value missing");
  if (!Array.isArray(x.trials)) return [...p, "trials missing"];
  (x.trials as Record<string, unknown>[]).forEach((t, i) => {
    const mode = t.responseMode as string;
    if (!OUTCOMES[mode]) p.push(`trial ${i}: responseMode invalid`);
    else if (!OUTCOMES[mode].includes(t.outcome as string)) p.push(`trial ${i}: outcome ${String(t.outcome)} invalid for ${mode}`);
    if (typeof t.scored !== "boolean") p.push(`trial ${i}: scored missing`);
    if (t.rtMs !== null && typeof t.rtMs !== "number") p.push(`trial ${i}: rtMs invalid`);
  });
  if (x.trials.length) {
    const scored = (x.trials as { scored: boolean; correct: boolean }[]).filter((t) => t.scored);
    const acc = scored.length ? scored.filter((t) => t.correct).length / scored.length : 0;
    if (Math.abs(acc - (x.accuracy as number)) > 1e-9) p.push("accuracy does not equal correct ÷ scored trials");
  }
  return p;
}
