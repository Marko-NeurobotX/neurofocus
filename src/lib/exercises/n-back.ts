import type { TrialRecord } from "@/domain/types";
import { type DiscreteLogic, type Trial, listSession } from "./engine";
import { accuracy, count, mean, median, validRts } from "./metrics";
import { shuffle, substream } from "./rng";

/** N-back (Kirchner 1958). Blocks of 20 + n with exactly 6 targets (30 %). */

export interface NBackStimulus {
  item: number; // grid cell 0–8 or symbol 0–7
  variant: string;
  n: number;
}

export type NBackParams = { n: number; blocks: number; soaMs: number; adaptive: boolean; variant: string };

export const NB_STIMULUS_MS = 500;
const TARGETS = 6;

/** One block. Targets placed at random eligible positions; non-targets never match n back. */
export function nbackBlock(n: number, variant: string, soaMs: number, rand: () => number, block: number): Trial<NBackStimulus>[] {
  const len = 20 + n;
  const pool = variant === "position" ? 9 : 8;
  const targetIdx = new Set(shuffle(rand, Array.from({ length: len - n }, (_, i) => i + n)).slice(0, TARGETS));
  const items: number[] = [];
  for (let i = 0; i < len; i++) {
    if (targetIdx.has(i)) {
      items.push(items[i - n]);
      continue;
    }
    let candidate = Math.floor(rand() * pool);
    // Avoid accidental targets and immediate repetitions.
    while ((i >= n && candidate === items[i - n]) || (i >= 1 && candidate === items[i - 1])) candidate = (candidate + 1) % pool;
    items.push(candidate);
  }
  return items.map((item, i) => {
    const target = targetIdx.has(i);
    return {
      condition: i < n ? "filler" : target ? "target" : "nontarget",
      stimulus: { item, variant, n },
      label: `${variant}=${item};n=${n}`,
      data: { item, n, variant, target },
      responseMode: "detection",
      scored: i >= n,
      expected: target ? "match" : null,
      stimulusMs: NB_STIMULUS_MS,
      windowMs: soaMs,
      fixedSoa: true,
      itiMs: 0,
      block,
      level: n,
    };
  });
}

export const nBack: DiscreteLogic<NBackParams, NBackStimulus> = {
  kind: "discrete",
  params(level, variant) {
    const v = variant ?? "position";
    if (level === "beginner") return { n: 1, blocks: 2, soaMs: 3000, adaptive: false, variant: v };
    if (level === "advanced") return { n: 3, blocks: 2, soaMs: 2500, adaptive: false, variant: v };
    if (level === "adaptive") return { n: 1, blocks: 4, soaMs: 2500, adaptive: true, variant: v };
    return { n: 2, blocks: 2, soaMs: 2500, adaptive: false, variant: v };
  },
  session(p, seed) {
    if (!p.adaptive) {
      const trials = Array.from({ length: p.blocks }, (_, b) => nbackBlock(p.n, p.variant, p.soaMs, substream(seed, b), b)).flat();
      return listSession(trials);
    }
    return {
      total: p.blocks * (20 + p.n),
      next({ history }) {
        const { block, offset, n } = adaptivePosition(history, p.n);
        if (block >= p.blocks) return null;
        return nbackBlock(n, p.variant, p.soaMs, substream(seed, block, n), block)[offset];
      },
    };
  },
  practice(p, seed) {
    return listSession(nbackBlock(p.n, p.variant, Math.max(p.soaMs, 3000), substream(seed, 99), 0).slice(0, 10 + p.n));
  },
  score(records) {
    const scored = records.filter((r) => r.condition !== "filler");
    const hits = count(scored, (r) => r.outcome === "hit");
    const misses = count(scored, (r) => r.outcome === "miss");
    const fas = count(scored, (r) => r.outcome === "false-alarm");
    const crs = count(scored, (r) => r.outcome === "correct-rejection");
    const ns = records.map((r) => r.level ?? 1);
    const adaptive = new Set(ns).size > 1;
    return {
      primaryMetric: adaptive ? "meanN" : "accuracy",
      accuracy: accuracy(scored),
      medianRtMs: median(validRts(scored, (r) => r.outcome === "hit")),
      metrics: {
        accuracy: accuracy(scored),
        hits,
        misses,
        falseAlarms: fas,
        correctRejections: crs,
        hitRate: hits + misses ? hits / (hits + misses) : 0,
        falseAlarmRate: fas + crs ? fas / (fas + crs) : 0,
        medianHitRt: median(validRts(scored, (r) => r.outcome === "hit")),
        maxN: Math.max(...ns),
        meanN: Math.round(mean(blockNs(records)) * 100) / 100,
      },
    };
  },
};

function blockNs(records: TrialRecord[]) {
  const byBlock = new Map<number, number>();
  for (const r of records) byBlock.set(r.block, r.level ?? 1);
  return [...byBlock.values()];
}

/**
 * Where the next trial sits in an adaptive session. After each block:
 * ≤ 2 errors → n + 1; ≥ 6 errors → n − 1 (minimum 1). Rule after Jaeggi et al. (2008).
 */
export function adaptivePosition(history: TrialRecord[], startN: number) {
  let n = startN;
  let block = 0;
  let i = 0;
  while (i + 20 + n <= history.length) {
    const slice = history.slice(i, i + 20 + n).filter((r) => r.condition !== "filler");
    const errors = slice.filter((r) => !r.correct).length;
    i += 20 + n;
    if (errors <= 2) n += 1;
    else if (errors >= 6) n = Math.max(1, n - 1);
    block += 1;
  }
  return { block, offset: history.length - i, n };
}
