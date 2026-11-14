import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, jitter, listSession } from "./engine";
import { accuracy, medianRt, stepRule } from "./metrics";
import { pick, substream } from "./rng";

/**
 * Parity / magnitude task switching. Predictable AABB runs (Rogers & Monsell
 * 1995) or random cued switches with a set cue–stimulus interval (Meiran 1996).
 */

export type TsTask = "parity" | "magnitude";

export interface TsStimulus {
  task: TsTask;
  digit: number;
  cueMs: number;
}

export type TsParams = { sequence: string; csiMs: number; trials: number; adaptive: boolean };

export const CSI_STEPS = [800, 600, 400, 200, 100];
const DIGITS = [1, 2, 3, 4, 6, 7, 8, 9];
const BLOCK = 16;

export function correctKey(task: TsTask, digit: number): "left" | "right" {
  if (task === "parity") return digit % 2 === 1 ? "left" : "right";
  return digit < 5 ? "left" : "right";
}

function tasksFor(sequence: string, n: number, rand: () => number): TsTask[] {
  if (sequence === "runs") return Array.from({ length: n }, (_, i) => (Math.floor(i / 2) % 2 === 0 ? "parity" : "magnitude"));
  const out: TsTask[] = [pick(rand, ["parity", "magnitude"] as const)];
  for (let i = 1; i < n; i++) out.push(rand() < 0.5 ? out[i - 1] : out[i - 1] === "parity" ? "magnitude" : "parity");
  return out;
}

export function tsTrials(sequence: string, n: number, csiMs: number, rand: () => number, block: number, prevTask?: TsTask, level?: number) {
  const tasks = tasksFor(sequence, n, rand);
  return tasks.map((task, i): Trial<TsStimulus> => {
    const digit = pick(rand, DIGITS);
    const before = i === 0 ? prevTask : tasks[i - 1];
    const transition = before === undefined ? "first" : before === task ? "repeat" : "switch";
    const congruent = correctKey("parity", digit) === correctKey("magnitude", digit);
    return {
      condition: transition,
      stimulus: { task, digit, cueMs: csiMs },
      label: `task=${task};digit=${digit};${congruent ? "congruent" : "incongruent"}`,
      data: { task, digit, congruent, csiMs },
      expected: correctKey(task, digit),
      cueMs: csiMs,
      stimulusMs: null,
      windowMs: 3000,
      itiMs: jitter(rand, 400, 600),
      block,
      level,
    };
  });
}

export const taskSwitching: DiscreteLogic<TsParams, TsStimulus> = {
  kind: "discrete",
  params(level) {
    if (level === "beginner") return { sequence: "runs", csiMs: 800, trials: 32, adaptive: false };
    if (level === "advanced") return { sequence: "random", csiMs: 100, trials: 64, adaptive: false };
    if (level === "adaptive") return { sequence: "random", csiMs: 800, trials: 64, adaptive: true };
    return { sequence: "random", csiMs: 400, trials: 48, adaptive: false };
  },
  session(p, seed) {
    if (!p.adaptive) return listSession(tsTrials(p.sequence, p.trials, p.csiMs, substream(seed, 0), 0));
    return {
      total: p.trials,
      next({ history }) {
        if (history.length >= p.trials) return null;
        const block = Math.floor(history.length / BLOCK);
        const step = adaptiveCsiStep(history);
        const last = history[block * BLOCK - 1];
        const prev = (last?.stimulusData?.task ?? /task=(\w+)/.exec(last?.stimulus ?? "")?.[1]) as TsTask | undefined;
        return tsTrials("random", BLOCK, CSI_STEPS[step], substream(seed, block, step), block, prev, CSI_STEPS[step])[history.length % BLOCK];
      },
    };
  },
  practice(p, seed) {
    return listSession(tsTrials(p.sequence, 8, Math.max(p.csiMs, 600), substream(seed, 99), 0));
  },
  score(records) {
    // Exclude block-first trials and trials right after an error from RT costs (Monsell 2003).
    const clean = records.filter((r, i) => r.condition !== "first" && (i === 0 || records[i - 1].correct));
    const rtRepeat = medianRt(clean, (r) => r.condition === "repeat");
    const rtSwitch = medianRt(clean, (r) => r.condition === "switch");
    const accRepeat = accuracy(records, (r) => r.condition === "repeat");
    const accSwitch = accuracy(records, (r) => r.condition === "switch");
    const isCong = (r: TrialRecord) => (typeof r.stimulusData?.congruent === "boolean" ? r.stimulusData.congruent : r.stimulus.includes(";congruent"));
    return {
      primaryMetric: "switchCost",
      accuracy: accuracy(records),
      medianRtMs: medianRt(records),
      metrics: {
        accuracy: accuracy(records),
        rtRepeat,
        rtSwitch,
        switchCost: rtRepeat && rtSwitch ? rtSwitch - rtRepeat : 0,
        errorSwitchCost: Math.round((accRepeat - accSwitch) * 1000) / 10,
        congruencyEffect: medianRt(clean, (r) => !isCong(r)) - medianRt(clean, isCong),
      },
    };
  },
};

/** Cue–stimulus interval step for the next 16-trial block: ≥ 90 % → shorter; < 75 % → longer. */
export function adaptiveCsiStep(history: TrialRecord[]) {
  let step = 0;
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    step = Math.min(CSI_STEPS.length - 1, Math.max(0, step + stepRule(accuracy(history.slice(b * BLOCK, (b + 1) * BLOCK)), 0.9, 0.75)));
  }
  return step;
}
