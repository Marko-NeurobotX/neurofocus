import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, listSession } from "./engine";
import { accuracy, count, medianRt, stepRule } from "./metrics";
import { int, pick, substream } from "./rng";

/** Same/different perceptual comparison in a fixed 60-second window (processing speed; Salthouse 1996). */

export const SM_SHAPES = ["circle", "square", "triangle", "diamond", "star", "hexagon", "cross", "ring"] as const;
export type SmShape = (typeof SM_SHAPES)[number];

export interface Glyph {
  shape: SmShape;
  tone: number;
}

export interface SmStimulus {
  left: Glyph[];
  right: Glyph[];
  diff: "none" | "shape" | "tone" | "order";
}

export type SmParams = { length: number; diffs: string; adaptive: boolean; seconds: number };

const MAX_TRIALS = 200;
const BLOCK = 10;
const TONES = 4;

export function smTrial(length: number, diffs: string[], rand: () => number, block: number, level?: number): Trial<SmStimulus> {
  const left: Glyph[] = Array.from({ length }, () => ({ shape: pick(rand, SM_SHAPES), tone: int(rand, 0, TONES - 1) }));
  const same = rand() < 0.5;
  let right = left.map((g) => ({ ...g }));
  let diff: SmStimulus["diff"] = "none";
  if (!same) {
    const options = diffs.filter((d) => d !== "order" || (length > 1 && new Set(left.map((g) => `${g.shape}${g.tone}`)).size > 1));
    diff = pick(rand, options) as SmStimulus["diff"];
    const i = int(rand, 0, length - 1);
    if (diff === "shape") right[i] = { ...right[i], shape: SM_SHAPES[(SM_SHAPES.indexOf(right[i].shape) + int(rand, 1, SM_SHAPES.length - 1)) % SM_SHAPES.length] };
    if (diff === "tone") right[i] = { ...right[i], tone: (right[i].tone + int(rand, 1, TONES - 1)) % TONES };
    if (diff === "order") {
      let j = (i + 1) % length;
      while (`${right[j].shape}${right[j].tone}` === `${right[i].shape}${right[i].tone}`) j = (j + 1) % length;
      right = [...right];
      [right[i], right[j]] = [right[j], right[i]];
    }
  }
  const enc = (g: Glyph[]) => g.map((x) => `${x.shape}.${x.tone}`).join("+");
  return {
    condition: diff === "none" ? "same" : `diff-${diff}`,
    stimulus: { left, right, diff },
    label: `${enc(left)} | ${enc(right)}`,
    data: { left: left.map((g) => ({ ...g })), right: right.map((g) => ({ ...g })), diff, length },
    expected: diff === "none" ? "same" : "different",
    stimulusMs: null,
    windowMs: null,
    itiMs: 150,
    block,
    level: level ?? length,
  };
}

function diffsFor(diffs: string, shapeOnly: boolean, length: number) {
  const list = diffs.split(",").filter((d) => !(shapeOnly && d === "tone") && !(d === "order" && length < 2));
  return list.length ? list : ["shape"];
}

export const symbolMatching: DiscreteLogic<SmParams & { shapeOnly: boolean }, SmStimulus> = {
  kind: "discrete",
  params(level, _variant, options) {
    const shapeOnly = !!options.shapeOnly;
    if (level === "beginner") return { length: 1, diffs: "shape", adaptive: false, seconds: 60, shapeOnly };
    if (level === "advanced") return { length: 3, diffs: "shape,tone,order", adaptive: false, seconds: 60, shapeOnly };
    if (level === "adaptive") return { length: 1, diffs: "shape,tone,order", adaptive: true, seconds: 60, shapeOnly };
    return { length: 2, diffs: "shape,tone", adaptive: false, seconds: 60, shapeOnly };
  },
  session(p, seed) {
    return {
      timeLimitMs: p.seconds * 1000,
      next({ history, elapsedMs }) {
        if (elapsedMs >= p.seconds * 1000 || history.length >= MAX_TRIALS) return null;
        const length = p.adaptive ? adaptiveLength(history, p.length) : p.length;
        return smTrial(length, diffsFor(p.diffs, p.shapeOnly, length), substream(seed, history.length), Math.floor(history.length / BLOCK));
      },
    };
  },
  practice(p, seed) {
    return listSession(Array.from({ length: 6 }, (_, i) => smTrial(p.length, diffsFor(p.diffs, p.shapeOnly, p.length), substream(seed, 99, i), 0)));
  },
  score(records, p) {
    const correct = count(records, (r) => r.correct);
    return {
      primaryMetric: "correctPerMinute",
      accuracy: accuracy(records),
      medianRtMs: medianRt(records),
      metrics: {
        accuracy: accuracy(records),
        correct,
        correctPerMinute: Math.round((correct / p.seconds) * 60 * 10) / 10,
        errors: records.length - correct,
        errorsShape: count(records, (r) => r.condition === "diff-shape" && !r.correct),
        errorsTone: count(records, (r) => r.condition === "diff-tone" && !r.correct),
        errorsOrder: count(records, (r) => r.condition === "diff-order" && !r.correct),
        falseDifferent: count(records, (r) => r.condition === "same" && !r.correct),
        medianRt: medianRt(records),
        maxLength: Math.max(0, ...records.map((r) => r.level ?? 0)),
      },
    };
  },
};

/** String length for the next trial: every 10 trials, ≥ 90 % → +1; < 80 % → −1 (1–4). */
export function adaptiveLength(history: TrialRecord[], start: number) {
  let len = start;
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    len = Math.min(4, Math.max(1, len + stepRule(accuracy(history.slice(b * BLOCK, (b + 1) * BLOCK)), 0.9, 0.8)));
  }
  return len;
}
