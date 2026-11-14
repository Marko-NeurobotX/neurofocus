import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, listSession } from "./engine";
import { accuracy, median, validRts } from "./metrics";
import { pick, shuffle, substream } from "./rng";

/**
 * Exploratory matrix puzzles in the rule family described by Carpenter, Just &
 * Shell (1990). Not Raven's matrices and not an intelligence measure.
 */

export const PR_SHAPES = ["circle", "square", "triangle", "diamond", "hexagon", "star"] as const;
export type PrAttr = "shape" | "count" | "tone";
export type PrRule = "column" | "row" | "distribution";

export interface PrCell {
  shape: (typeof PR_SHAPES)[number];
  count: number; // 1–3
  tone: number; // 0–2
}

export interface PrStimulus {
  cells: PrCell[]; // 8 cells, row-major, last missing
  options: PrCell[];
  rules: { attr: PrAttr; rule: PrRule }[];
}

export type PrParams = { rules: number; options: number; items: number; adaptive: boolean };

const ATTRS: PrAttr[] = ["shape", "count", "tone"];

function valueAt(rule: PrRule, values: number[], r: number, c: number) {
  if (rule === "column") return values[c];
  if (rule === "row") return values[r];
  return values[(r + c) % 3];
}

export function prItem(ruleCount: number, optionCount: number, rand: () => number) {
  const varying = shuffle(rand, ATTRS).slice(0, ruleCount);
  const rules = varying.map((attr) => ({ attr, rule: pick(rand, ["column", "row", "distribution"] as const) }));
  const shapeVals = shuffle(rand, PR_SHAPES.map((_, i) => i)).slice(0, 3);
  const toneVals = shuffle(rand, [0, 1, 2]);
  const countVals = shuffle(rand, [1, 2, 3]);
  const base = { shape: shapeVals[0], count: countVals[0], tone: toneVals[0] };
  const grid: PrCell[] = [];
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const v = { ...base };
      for (const { attr, rule } of rules) {
        const values = attr === "shape" ? shapeVals : attr === "count" ? countVals : toneVals;
        v[attr] = valueAt(rule, values, r, c);
      }
      grid.push({ shape: PR_SHAPES[v.shape], count: v.count, tone: v.tone });
    }
  }
  const answer = grid[8];
  const key = (x: PrCell) => `${x.shape}${x.count}${x.tone}`;
  const options = new Map([[key(answer), answer]]);
  let guard = 0;
  while (options.size < optionCount && guard++ < 200) {
    // Distractors differ from the answer in one attribute, preferring the varying ones.
    const attr = guard < 60 ? pick(rand, varying) : pick(rand, ATTRS);
    const d = { ...answer };
    if (attr === "shape") d.shape = pick(rand, PR_SHAPES.filter((s) => s !== answer.shape));
    if (attr === "count") d.count = pick(rand, [1, 2, 3].filter((n) => n !== answer.count));
    if (attr === "tone") d.tone = pick(rand, [0, 1, 2].filter((n) => n !== answer.tone));
    options.set(key(d), d);
  }
  const shuffled = shuffle(rand, [...options.values()]);
  return { cells: grid.slice(0, 8), options: shuffled, rules, answerIndex: shuffled.findIndex((o) => key(o) === key(answer)) };
}

function prTrial(ruleCount: number, optionCount: number, rand: () => number, index: number): Trial<PrStimulus> {
  const item = prItem(ruleCount, optionCount, rand);
  return {
    condition: `rules-${ruleCount}`,
    stimulus: { cells: item.cells, options: item.options, rules: item.rules },
    label: `item=${index};rules=${item.rules.map((r) => `${r.attr}:${r.rule}`).join(",")}`,
    data: { item: index, rules: item.rules.map((r) => ({ ...r })), answerIndex: item.answerIndex, options: item.options.length },
    expected: String(item.answerIndex),
    stimulusMs: null,
    windowMs: 60_000,
    itiMs: 400,
    block: 0,
    level: ruleCount,
  };
}

export const patternRecognition: DiscreteLogic<PrParams, PrStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { rules: 1, options: 4, items: 8, adaptive: false };
    if (level === "advanced") return { rules: 3, options: 6, items: 12, adaptive: false };
    if (level === "adaptive") return { rules: 1, options: 6, items: 12, adaptive: true };
    return { rules: 2, options: 6, items: 10, adaptive: false };
  },
  session(p, seed) {
    if (!p.adaptive) return listSession(Array.from({ length: p.items }, (_, i) => prTrial(p.rules, p.options, substream(seed, i), i)));
    return {
      total: p.items,
      next({ history }) {
        if (history.length >= p.items) return null;
        return prTrial(adaptiveRules(history), p.options, substream(seed, history.length), history.length);
      },
    };
  },
  practice(p, seed) {
    return listSession([0, 1].map((i) => prTrial(1, Math.min(p.options, 4), substream(seed, 99, i), i)));
  },
  score(records) {
    const byRules = (k: number) => accuracy(records, (r) => r.level === k);
    const has = (k: number) => records.some((r) => r.level === k);
    return {
      primaryMetric: "accuracy",
      accuracy: accuracy(records),
      medianRtMs: median(validRts(records)),
      metrics: {
        accuracy: accuracy(records),
        itemsCorrect: records.filter((r) => r.correct).length,
        medianSolveMs: median(validRts(records)),
        timeouts: records.filter((r) => r.response === null).length,
        ...(has(1) ? { acc1: byRules(1) } : {}),
        ...(has(2) ? { acc2: byRules(2) } : {}),
        ...(has(3) ? { acc3: byRules(3) } : {}),
      },
    };
  },
};

/** Rules for the next item: two correct in a row → +1; an error → −1 (1–3). */
export function adaptiveRules(history: TrialRecord[]) {
  let k = 1;
  let streak = 0;
  for (const r of history) {
    if (r.correct) {
      streak += 1;
      if (streak >= 2) {
        k = Math.min(3, k + 1);
        streak = 0;
      }
    } else {
      k = Math.max(1, k - 1);
      streak = 0;
    }
  }
  return k;
}
