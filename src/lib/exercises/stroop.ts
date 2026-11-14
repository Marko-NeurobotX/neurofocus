import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, listSession } from "./engine";
import { accuracy, count, median, medianRt, stepRule } from "./metrics";
import { shuffleNoRepeat, substream } from "./rng";

/** Stroop with congruent, incongruent and neutral (XXXX) trials (MacLeod 1991). */

export const STROOP_COLORS = ["red", "blue", "green", "yellow", "orange", "purple"] as const;
export type StroopColor = (typeof STROOP_COLORS)[number];
export type StroopCondition = "congruent" | "incongruent" | "neutral";

export interface StroopStimulus {
  word: StroopColor | null; // null = neutral XXXX string
  ink: StroopColor;
  length: number;
}

export type StroopParams = {
  colors: number;
  trials: number;
  blocks: number;
  deadlineMs: number; // 0 = none
  adaptive: boolean;
};

const COLOR_STEPS = [3, 4, 6];
const BLOCK = 12;
const WORD_LENGTH: Record<StroopColor, number> = { red: 6, blue: 5, green: 6, yellow: 4, orange: 11, purple: 10 };

/** Equal thirds, inks balanced within each condition, no identical neighbours. */
export function stroopBlock(colors: number, n: number, rand: () => number, block: number, deadlineMs: number, level?: number) {
  const palette = STROOP_COLORS.slice(0, colors);
  const per = Math.floor(n / 3);
  const stims: (StroopStimulus & { condition: StroopCondition })[] = [];
  (["congruent", "incongruent", "neutral"] as const).forEach((condition, ci) => {
    for (let i = 0; i < per; i++) {
      const ink = palette[(i + ci) % palette.length];
      let word: StroopColor | null = null;
      if (condition === "congruent") word = ink;
      if (condition === "incongruent") word = palette[(palette.indexOf(ink) + 1 + (i % (palette.length - 1))) % palette.length];
      const length = word ? WORD_LENGTH[word] : WORD_LENGTH[palette[(i + 1) % palette.length]];
      stims.push({ word, ink, length: Math.min(length, 6), condition });
    }
  });
  return shuffleNoRepeat(rand, stims, (s) => `${s.word}-${s.ink}`).map(
    (s): Trial<StroopStimulus> => ({
      condition: s.condition,
      stimulus: { word: s.word, ink: s.ink, length: s.length },
      label: `word=${s.word ?? "XXXX"};ink=${s.ink}`,
      data: { word: s.word, ink: s.ink, colors },
      expected: s.ink,
      stimulusMs: null,
      windowMs: deadlineMs || null,
      itiMs: 500,
      block,
      level,
    }),
  );
}

export const stroop: DiscreteLogic<StroopParams, StroopStimulus> = {
  kind: "discrete",
  params(level, _variant, options) {
    const deadlineMs = options.timed ? 2000 : 0;
    if (level === "beginner") return { colors: 3, trials: 24, blocks: 1, deadlineMs, adaptive: false };
    if (level === "advanced") return { colors: 6, trials: 48, blocks: 1, deadlineMs, adaptive: false };
    if (level === "adaptive") return { colors: 4, trials: 48, blocks: 4, deadlineMs, adaptive: true };
    return { colors: 4, trials: 36, blocks: 1, deadlineMs, adaptive: false };
  },
  session(p, seed) {
    if (!p.adaptive) return listSession(stroopBlock(p.colors, p.trials, substream(seed, 0), 0, p.deadlineMs));
    return {
      total: p.trials,
      next({ history }) {
        const block = Math.floor(history.length / BLOCK);
        if (block >= p.blocks) return null;
        const colors = adaptiveColors(history, p.colors);
        const trials = stroopBlock(colors, BLOCK, substream(seed, block, colors), block, p.deadlineMs, colors);
        return trials[history.length % BLOCK];
      },
    };
  },
  practice(p, seed) {
    return listSession(stroopBlock(Math.min(p.colors, 4), 6, substream(seed, 99), 0, p.deadlineMs));
  },
  score(records) {
    const rt = (c: StroopCondition) => medianRt(records, (r) => r.condition === c);
    const congruent = rt("congruent");
    const neutral = rt("neutral");
    const incongruent = rt("incongruent");
    const levels = records.map((r) => r.level).filter((l): l is number => l !== undefined);
    return {
      primaryMetric: "interference",
      accuracy: accuracy(records),
      medianRtMs: medianRt(records),
      metrics: {
        accuracy: accuracy(records),
        rtCongruent: congruent,
        rtNeutral: neutral,
        rtIncongruent: incongruent,
        interference: incongruent && neutral ? incongruent - neutral : 0,
        facilitation: neutral && congruent ? neutral - congruent : 0,
        errorsIncongruent: count(records, (r) => r.condition === "incongruent" && !r.correct),
        timeouts: count(records, (r) => r.response === null),
        ...(levels.length ? { maxColors: Math.max(...levels), medianColors: median(levels) } : {}),
      },
    };
  },
};

/** Colours for the next 12-trial block: ≥ 92 % correct → step up; < 75 % → step down. */
export function adaptiveColors(history: TrialRecord[], start: number) {
  let idx = COLOR_STEPS.indexOf(start);
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    const slice = history.slice(b * BLOCK, (b + 1) * BLOCK);
    idx = Math.min(COLOR_STEPS.length - 1, Math.max(0, idx + stepRule(accuracy(slice), 0.92, 0.75)));
  }
  return COLOR_STEPS[idx];
}
