import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, jitter, listSession } from "./engine";
import { accuracy, count, medianRt, slope, stepRule, validRts } from "./metrics";
import { shuffle, substream } from "./rng";

/** Feature vs conjunction search (Treisman & Gelade 1980). Target: tone-A circle. */

export type SearchCondition = "feature" | "conjunction";

export interface SearchItem {
  x: number; // 0–1
  y: number; // 0–1
  shape: "circle" | "square";
  tone: 0 | 1; // 0 = target tone (orange / filled), 1 = other (blue / outline)
  target?: boolean;
}

export interface SearchStimulus {
  items: SearchItem[];
  present: boolean;
  setSize: number;
}

export type SearchParams = {
  conditions: string; // "feature" | "conjunction" | "both"
  setSizes: string; // comma list
  trials: number;
  adaptive: boolean;
};

const ADAPTIVE_SIZES = [4, 8, 12, 16, 20, 24];
const BLOCK = 8;
const COLS = 6;
const ROWS = 4;

export function searchDisplay(condition: SearchCondition, setSize: number, present: boolean, rand: () => number): SearchItem[] {
  const cells = shuffle(rand, Array.from({ length: COLS * ROWS }, (_, i) => i)).slice(0, setSize);
  return cells.map((cell, i) => {
    const x = ((cell % COLS) + 0.5 + (rand() - 0.5) * 0.5) / COLS;
    const y = (Math.floor(cell / COLS) + 0.5 + (rand() - 0.5) * 0.5) / ROWS;
    if (present && i === 0) return { x, y, shape: "circle", tone: 0, target: true };
    if (condition === "feature") return { x, y, shape: "circle", tone: 1 };
    // Conjunction: half share the target's tone, half share its shape.
    return i % 2 === 0 ? { x, y, shape: "square", tone: 0 } : { x, y, shape: "circle", tone: 1 };
  });
}

function makeTrials(conditions: SearchCondition[], sizes: number[], n: number, rand: () => number, block: number, level?: number) {
  const cells: { condition: SearchCondition; size: number; present: boolean }[] = [];
  let i = 0;
  while (cells.length < n) {
    const condition = conditions[i % conditions.length];
    const size = sizes[Math.floor(i / conditions.length) % sizes.length];
    const present = Math.floor(i / (conditions.length * sizes.length)) % 2 === 0;
    cells.push({ condition, size, present });
    i++;
  }
  return shuffle(rand, cells).map(
    (c): Trial<SearchStimulus> => ({
      condition: c.condition,
      stimulus: { items: searchDisplay(c.condition, c.size, c.present, rand), present: c.present, setSize: c.size },
      label: `${c.condition};n=${c.size};${c.present ? "present" : "absent"}`,
      data: { condition: c.condition, setSize: c.size, present: c.present },
      expected: c.present ? "present" : "absent",
      stimulusMs: null,
      windowMs: 6000,
      itiMs: jitter(rand, 500, 800),
      block,
      level: level ?? c.size,
    }),
  );
}

export const visualSearch: DiscreteLogic<SearchParams, SearchStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { conditions: "feature", setSizes: "4,8", trials: 24, adaptive: false };
    if (level === "advanced") return { conditions: "conjunction", setSizes: "8,16,24", trials: 48, adaptive: false };
    if (level === "adaptive") return { conditions: "conjunction", setSizes: "8", trials: 48, adaptive: true };
    return { conditions: "both", setSizes: "4,8,16", trials: 48, adaptive: false };
  },
  session(p, seed) {
    const conditions: SearchCondition[] = p.conditions === "both" ? ["feature", "conjunction"] : [p.conditions as SearchCondition];
    const sizes = p.setSizes.split(",").map(Number);
    if (!p.adaptive) return listSession(makeTrials(conditions, sizes, p.trials, substream(seed, 0), 0));
    return {
      total: p.trials,
      next({ history }) {
        const block = Math.floor(history.length / BLOCK);
        if (history.length >= p.trials) return null;
        const size = adaptiveSize(history, sizes[0]);
        return makeTrials(["conjunction"], [size], BLOCK, substream(seed, block, size), block, size)[history.length % BLOCK];
      },
    };
  },
  practice(_p, seed) {
    return listSession(makeTrials(["feature", "conjunction"], [6], 6, substream(seed, 99), 0));
  },
  score(records) {
    const slopeFor = (c: SearchCondition) => {
      const rs = records.filter((r) => r.condition === c && r.expected === "present");
      const xs: number[] = [];
      const ys: number[] = [];
      for (const r of rs) {
        const rt = validRts([r])[0];
        if (rt === undefined) continue;
        xs.push(Number(r.stimulusData?.setSize ?? /n=(\d+)/.exec(r.stimulus)?.[1] ?? 0));
        ys.push(rt);
      }
      return new Set(xs).size >= 2 ? slope(xs, ys) : 0;
    };
    const hasConj = records.some((r) => r.condition === "conjunction");
    const hasMultipleSizes = new Set(records.map((r) => r.level)).size > 1;
    const metrics = {
      accuracy: accuracy(records),
      rtPresent: medianRt(records, (r) => r.expected === "present"),
      rtAbsent: medianRt(records, (r) => r.expected === "absent"),
      missRate: records.some((r) => r.expected === "present") ? 1 - accuracy(records, (r) => r.expected === "present") : 0,
      slopeFeature: slopeFor("feature"),
      slopeConjunction: slopeFor("conjunction"),
      timeouts: count(records, (r) => r.response === null),
      maxSetSize: Math.max(0, ...records.map((r) => r.level ?? 0)),
    };
    return {
      primaryMetric: hasConj && hasMultipleSizes ? "slopeConjunction" : hasMultipleSizes ? "slopeFeature" : "rtPresent",
      accuracy: metrics.accuracy,
      medianRtMs: medianRt(records),
      metrics,
    };
  },
};

/** Set size for the next 8-trial block: ≥ 90 % → +4 items; < 75 % → −4. */
export function adaptiveSize(history: TrialRecord[], start: number) {
  let idx = ADAPTIVE_SIZES.indexOf(start);
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    idx = Math.min(ADAPTIVE_SIZES.length - 1, Math.max(0, idx + stepRule(accuracy(history.slice(b * BLOCK, (b + 1) * BLOCK)), 0.9, 0.75)));
  }
  return ADAPTIVE_SIZES[idx];
}
