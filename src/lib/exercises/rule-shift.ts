import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial } from "./engine";
import { accuracy, count } from "./metrics";
import { shuffle, substream } from "./rng";

/**
 * Card sorting with an unannounced rule that changes after a run of correct
 * sorts (after Berg 1948). Own stimuli and scoring; not the commercial WCST.
 */

export type Dimension = "color" | "shape" | "count";

/** Reference cards: index i has count i+1, shape i, tone i. */
export const REFERENCE_SHAPES = ["triangle", "star", "cross", "circle"] as const;

export interface RsCard {
  color: number; // reference index the colour points to
  shape: number;
  count: number;
}

export interface RsStimulus {
  card: RsCard;
}

export type RsParams = { dims: number; criterion: number; announce: boolean; maxTrials: number; maxCategories: number };

const ORDER: Dimension[] = ["color", "shape", "count"];

export function rulesFor(dims: number): Dimension[] {
  return ORDER.slice(0, dims);
}

/** Replays history to find the current rule, run length and categories. */
export function ruleState(history: TrialRecord[], p: RsParams) {
  const rules = rulesFor(p.dims);
  let ruleIdx = 0;
  let run = 0;
  let categories = 0;
  let justShifted = false;
  for (const r of history) {
    justShifted = false;
    run = r.correct ? run + 1 : 0;
    if (run >= p.criterion) {
      categories += 1;
      ruleIdx += 1;
      run = 0;
      justShifted = true;
    }
  }
  return { rule: rules[ruleIdx % rules.length], prev: ruleIdx > 0 ? rules[(ruleIdx - 1) % rules.length] : null, categories, justShifted };
}

/** Each dimension points to a different reference card, so every sort is unambiguous. */
export function rsCard(rand: () => number): RsCard {
  const [color, shape, count] = shuffle(rand, [0, 1, 2, 3]);
  return { color, shape, count };
}

export const ruleShift: DiscreteLogic<RsParams, RsStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { dims: 2, criterion: 6, announce: true, maxTrials: 36, maxCategories: 5 };
    if (level === "advanced") return { dims: 3, criterion: 5, announce: false, maxTrials: 60, maxCategories: 8 };
    return { dims: 3, criterion: 8, announce: false, maxTrials: 48, maxCategories: 5 };
  },
  session(p, seed) {
    return {
      total: p.maxTrials,
      next({ history }) {
        const state = ruleState(history, p);
        if (history.length >= p.maxTrials || state.categories >= p.maxCategories) return null;
        const card = rsCard(substream(seed, history.length));
        const trial: Trial<RsStimulus> = {
          condition: state.prev ? "after-shift" : "first-rule",
          stimulus: { card },
          label: `color=${card.color};shape=${card.shape};count=${card.count};rule=${state.rule};prev=${state.prev ?? "-"}`,
          data: { color: card.color, shape: card.shape, count: card.count, rule: state.rule, prev: state.prev },
          expected: String(card[state.rule]),
          stimulusMs: null,
          windowMs: null,
          itiMs: 250,
          block: state.categories,
          feedback: true,
        };
        if (p.announce && state.justShifted) trial.announce = "rule-changed";
        return trial;
      },
    };
  },
  practice(p, seed) {
    const practiceParams = { ...p, criterion: 3, maxTrials: 8, maxCategories: 2 };
    return ruleShift.session(practiceParams, seed + 99);
  },
  score(records, p) {
    // v3 trials carry structured data; v2 trials only the label.
    const parse = (r: TrialRecord): Record<string, string> =>
      r.stimulusData
        ? Object.fromEntries(Object.entries(r.stimulusData).map(([k, v]) => [k, v === null ? "-" : String(v)]))
        : Object.fromEntries(r.stimulus.split(";").map((kv) => kv.split("=")));
    let run = 0;
    let perseverative = 0;
    let failureToMaintain = 0;
    let firstCategoryAt = 0;
    let categories = 0;
    records.forEach((r, i) => {
      const f = parse(r);
      if (!r.correct) {
        if (f.prev !== "-" && r.response === f[f.prev]) perseverative += 1;
        if (run >= 5) failureToMaintain += 1;
        run = 0;
        return;
      }
      run += 1;
      if (run >= p.criterion) {
        categories += 1;
        if (!firstCategoryAt) firstCategoryAt = i + 1;
        run = 0;
      }
    });
    const errors = count(records, (r) => !r.correct);
    return {
      primaryMetric: "categories",
      accuracy: accuracy(records),
      metrics: {
        accuracy: accuracy(records),
        categories,
        perseverativeErrors: perseverative,
        otherErrors: errors - perseverative,
        trialsToFirstCategory: firstCategoryAt,
        failureToMaintainSet: failureToMaintain,
        trials: records.length,
      },
    };
  },
};
