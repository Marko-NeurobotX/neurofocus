import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, jitter, listSession } from "./engine";
import { accuracy, medianRt, stepRule } from "./metrics";
import { shuffleNoRepeat, substream } from "./rng";

/** Arrow flanker task (after Eriksen & Eriksen 1974). Spacing is the difficulty parameter. */

export type FlankerCondition = "congruent" | "incongruent" | "neutral";

export interface FlankerStimulus {
  target: "left" | "right";
  condition: FlankerCondition;
  items: number;
  spacingEm: number;
}

export type FlankerParams = { items: number; spacingEm: number; trials: number; adaptive: boolean };

export const SPACING_STEPS = [1, 0.7, 0.45, 0.25, 0.1];
const BLOCK = 15;

export function flankerTrials(n: number, items: number, spacingEm: number, rand: () => number, block: number, level?: number) {
  const list: FlankerStimulus[] = [];
  for (let i = 0; i < n; i++) {
    const condition = (["congruent", "incongruent", "neutral"] as const)[i % 3];
    const target = Math.floor(i / 3) % 2 === 0 ? "left" : "right";
    list.push({ target, condition, items, spacingEm });
  }
  return shuffleNoRepeat(rand, list, (s) => `${s.condition}${s.target}`).map(
    (s): Trial<FlankerStimulus> => ({
      condition: s.condition,
      stimulus: s,
      label: `${s.condition};target=${s.target};spacing=${s.spacingEm}`,
      data: { condition: s.condition, target: s.target, items: s.items, spacingEm: s.spacingEm },
      expected: s.target,
      stimulusMs: null,
      windowMs: 2000,
      itiMs: jitter(rand, 400, 700),
      block,
      level,
    }),
  );
}

export const flanker: DiscreteLogic<FlankerParams, FlankerStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { items: 5, spacingEm: 1, trials: 30, adaptive: false };
    if (level === "advanced") return { items: 7, spacingEm: 0.1, trials: 60, adaptive: false };
    if (level === "adaptive") return { items: 5, spacingEm: 1, trials: 60, adaptive: true };
    return { items: 5, spacingEm: 0.35, trials: 45, adaptive: false };
  },
  session(p, seed) {
    if (!p.adaptive) return listSession(flankerTrials(p.trials, p.items, p.spacingEm, substream(seed, 0), 0));
    return {
      total: p.trials,
      next({ history }) {
        if (history.length >= p.trials) return null;
        const block = Math.floor(history.length / BLOCK);
        const step = adaptiveSpacingStep(history);
        return flankerTrials(BLOCK, p.items, SPACING_STEPS[step], substream(seed, block, step), block, step)[history.length % BLOCK];
      },
    };
  },
  practice(p, seed) {
    return listSession(flankerTrials(6, p.items, p.spacingEm, substream(seed, 99), 0));
  },
  score(records) {
    const rt = (c: FlankerCondition) => medianRt(records, (r) => r.condition === c);
    const congruent = rt("congruent");
    const incongruent = rt("incongruent");
    return {
      primaryMetric: "interference",
      accuracy: accuracy(records),
      medianRtMs: medianRt(records),
      metrics: {
        accuracy: accuracy(records),
        rtCongruent: congruent,
        rtNeutral: rt("neutral"),
        rtIncongruent: incongruent,
        interference: congruent && incongruent ? incongruent - congruent : 0,
        accCongruent: accuracy(records, (r) => r.condition === "congruent"),
        accIncongruent: accuracy(records, (r) => r.condition === "incongruent"),
        ...(records.some((r) => r.level !== undefined) ? { finalStep: Math.max(...records.map((r) => r.level ?? 0)) + 1 } : {}),
      },
    };
  },
};

/** Spacing step for the next 15-trial block: ≥ 90 % → closer; < 75 % → wider. */
export function adaptiveSpacingStep(history: TrialRecord[]) {
  let step = 0;
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    step = Math.min(SPACING_STEPS.length - 1, Math.max(0, step + stepRule(accuracy(history.slice(b * BLOCK, (b + 1) * BLOCK)), 0.9, 0.75)));
  }
  return step;
}
