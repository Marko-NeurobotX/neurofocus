import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, jitter, listSession } from "./engine";
import { accuracy, count, median, sd, validRts } from "./metrics";
import { shuffle, substream } from "./rng";

/**
 * Go/No-Go with controlled go probability (Wessel 2018). Timing is identical at
 * every level; only the go probability and length change.
 */

export interface GngStimulus {
  kind: "go" | "nogo";
  variant: string;
}

export type GngParams = { goProbability: number; trials: number; adaptive: boolean; variant: string };

export const GNG_TIMING = { stimulusMs: 600, windowMs: 800, itiMin: 700, itiMax: 1200 };
const BLOCK = 20;

export function gngBlock(n: number, goP: number, variant: string, rand: () => number, block: number, level?: number) {
  const nogo = Math.round(n * (1 - goP));
  let seq: GngStimulus["kind"][] = shuffle(rand, [...Array(n - nogo).fill("go"), ...Array(nogo).fill("nogo")]);
  // Never open a block with a no-go, so the first no-go tests inhibition rather than orientation.
  if (block === 0 && seq[0] === "nogo") {
    const k = seq.indexOf("go");
    seq = [...seq];
    [seq[0], seq[k]] = [seq[k], seq[0]];
  }
  return seq.map(
    (kind): Trial<GngStimulus> => ({
      condition: kind,
      stimulus: { kind, variant },
      label: `${variant}:${kind}`,
      data: { kind, variant, goProbability: goP },
      responseMode: "detection",
      expected: kind === "go" ? "go" : null,
      stimulusMs: GNG_TIMING.stimulusMs,
      windowMs: GNG_TIMING.windowMs,
      itiMs: jitter(rand, GNG_TIMING.itiMin, GNG_TIMING.itiMax),
      block,
      level: level ?? Math.round(goP * 100),
    }),
  );
}

export const goNoGo: DiscreteLogic<GngParams, GngStimulus> = {
  kind: "discrete",
  params(level, variant) {
    const v = variant ?? "shapes";
    if (level === "beginner") return { goProbability: 0.6, trials: 40, adaptive: false, variant: v };
    if (level === "advanced") return { goProbability: 0.85, trials: 80, adaptive: false, variant: v };
    if (level === "adaptive") return { goProbability: 0.7, trials: 80, adaptive: true, variant: v };
    return { goProbability: 0.75, trials: 60, adaptive: false, variant: v };
  },
  session(p, seed) {
    if (!p.adaptive) return listSession(gngBlock(p.trials, p.goProbability, p.variant, substream(seed, 0), 0));
    return {
      total: p.trials,
      next({ history }) {
        if (history.length >= p.trials) return null;
        const block = Math.floor(history.length / BLOCK);
        const goP = adaptiveGoProbability(history, p.goProbability);
        return gngBlock(BLOCK, goP, p.variant, substream(seed, block, goP * 100), block)[history.length % BLOCK];
      },
    };
  },
  practice(p, seed) {
    return listSession(gngBlock(8, 0.75, p.variant, substream(seed, 99), 0));
  },
  score(records) {
    const go = records.filter((r) => r.condition === "go");
    const nogo = records.filter((r) => r.condition === "nogo");
    const rts = validRts(go);
    const commissions = count(nogo, (r) => r.response !== null);
    const omissions = count(go, (r) => r.response === null);
    return {
      primaryMetric: "commissionRate",
      accuracy: accuracy(records),
      medianRtMs: median(rts),
      metrics: {
        accuracy: accuracy(records),
        commissions,
        commissionRate: nogo.length ? commissions / nogo.length : 0,
        omissions,
        omissionRate: go.length ? omissions / go.length : 0,
        medianGoRt: median(rts),
        sdGoRt: Math.round(sd(rts)),
        goProbability: Math.round((go.length / Math.max(1, records.length)) * 100) / 100,
      },
    };
  },
};

/** Go probability for the next 20-trial block: ≤ 10 % commissions → +5 %; ≥ 30 % → −5 % (60–90 %). */
export function adaptiveGoProbability(history: TrialRecord[], start: number) {
  let p = start;
  const blocks = Math.floor(history.length / BLOCK);
  for (let b = 0; b < blocks; b++) {
    const nogo = history.slice(b * BLOCK, (b + 1) * BLOCK).filter((r) => r.condition === "nogo");
    const rate = nogo.length ? nogo.filter((r) => r.response !== null).length / nogo.length : 0;
    if (rate <= 0.1) p += 0.05;
    else if (rate >= 0.3) p -= 0.05;
    p = Math.round(Math.min(0.9, Math.max(0.6, p)) * 100) / 100;
  }
  return p;
}
