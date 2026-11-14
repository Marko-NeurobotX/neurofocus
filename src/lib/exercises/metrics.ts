import type { TrialRecord } from "@/domain/types";

/** Responses faster than this are treated as anticipations (not stimulus-driven). */
export const ANTICIPATION_MS = 150;

export function median(xs: number[]) {
  if (xs.length === 0) return 0;
  const s = xs.toSorted((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return Math.round(s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2);
}

export function mean(xs: number[]) {
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0;
}

export function sd(xs: number[]) {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / (xs.length - 1));
}

/** RTs usable for statistics: correct, responded, not anticipations. */
export function validRts(records: TrialRecord[], filter: (r: TrialRecord) => boolean = () => true) {
  return records
    .filter((r) => r.correct && r.rtMs !== null && !r.anticipation && r.response !== null && filter(r))
    .map((r) => r.rtMs!);
}

export function medianRt(records: TrialRecord[], filter?: (r: TrialRecord) => boolean) {
  return median(validRts(records, filter));
}

export function accuracy(records: TrialRecord[], filter: (r: TrialRecord) => boolean = () => true) {
  const subset = records.filter(filter);
  return subset.length ? subset.filter((r) => r.correct).length / subset.length : 0;
}

export function pct(x: number) {
  return Math.round(x * 1000) / 10;
}

/** Ordinary least-squares slope of y on x. */
export function slope(xs: number[], ys: number[]) {
  if (xs.length < 2) return 0;
  const mx = mean(xs);
  const my = mean(ys);
  let num = 0;
  let den = 0;
  for (let i = 0; i < xs.length; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    den += (xs[i] - mx) ** 2;
  }
  return den === 0 ? 0 : Math.round((num / den) * 10) / 10;
}

export function count(records: TrialRecord[], filter: (r: TrialRecord) => boolean) {
  return records.filter(filter).length;
}

/** Block-wise step rule used by every adaptive level: one step up, down, or stay. */
export function stepRule(acc: number, up: number, down: number): -1 | 0 | 1 {
  if (acc >= up) return 1;
  if (acc < down) return -1;
  return 0;
}
