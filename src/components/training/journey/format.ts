import type { MetricCopy } from "@/i18n/content/types";
import type { Messages } from "@/i18n";

export function formatMetric(m: Messages, copy: MetricCopy | undefined, value: number | undefined) {
  if (value === undefined || Number.isNaN(value)) return "–";
  const unit = copy?.unit ?? "n";
  return m.training.units[unit](value);
}

/** Compare a value with the median of earlier values in the metric's "better" direction. */
export function compare(value: number, previous: number[], better?: "higher" | "lower") {
  if (!previous.length) return null;
  const s = previous.toSorted((a, b) => a - b);
  const med = s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
  const diff = value - med;
  const tolerance = Math.abs(med) * 0.02;
  let verdict: "better" | "worse" | "same" = "same";
  if (better && Math.abs(diff) > tolerance) verdict = (diff > 0) === (better === "higher") ? "better" : "worse";
  return { median: med, diff, verdict };
}

/**
 * Y-axis range that does not exaggerate change: always includes zero,
 * percentages use the full 0–100 range, and signed metrics keep zero visible.
 */
export function honestDomain(values: number[], unit?: string): [number, number] {
  if (unit === "pct") return [0, 100];
  const min = Math.min(0, ...values);
  const max = Math.max(0, ...values);
  const span = max - min || 1;
  return [min < 0 ? Math.floor(min - span * 0.1) : 0, Math.ceil(max + span * 0.1)];
}
