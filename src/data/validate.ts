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
