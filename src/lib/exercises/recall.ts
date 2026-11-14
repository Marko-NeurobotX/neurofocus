import type { DifficultyLevel, InputSource, TrialRecord } from "@/domain/types";
import type { ExerciseOptions } from "@/domain/exercises";
import { type Scored, trialAccuracy } from "./engine";
import { mean } from "./metrics";
import { substream } from "./rng";

/**
 * Span tasks: Memory Grid (Corsi-style) and Sequence Recall.
 * Fixed levels use the Kessels et al. (2000) procedure — two trials per length,
 * continue while at least one is correct. Adaptive uses a 1-up/1-down staircase.
 */

export type RecallOrder = "forward" | "reverse" | "any";

export interface RecallTrial {
  index: number;
  length: number;
  items: number[];
  order: RecallOrder;
  presentation: "sequential" | "simultaneous";
  itemMs: number;
  gapMs: number;
}

export interface RecallParams {
  [key: string]: number | string | boolean;
  pool: number; // grid cells or symbol count
  gridSize: number; // 0 for symbol tasks
  startLength: number;
  maxLength: number;
  itemMs: number;
  gapMs: number;
  order: RecallOrder;
  presentation: "sequential" | "simultaneous";
  procedure: "kessels" | "staircase";
  staircaseTrials: number;
  allowRepeats: boolean;
}

export interface RecallLogic {
  kind: "recall";
  params(level: DifficultyLevel, variant: string | undefined, options: ExerciseOptions): RecallParams;
  next(history: TrialRecord[], p: RecallParams, seed: number): RecallTrial | null;
  practice(p: RecallParams, seed: number): RecallTrial[];
  score(records: TrialRecord[], p: RecallParams): Scored;
}

const SPEED: Record<string, number> = { slow: 1.25, standard: 1, fast: 0.75 };

export function recallItems(length: number, p: RecallParams, rand: () => number) {
  const items: number[] = [];
  const unique = !p.allowRepeats || length <= p.pool;
  while (items.length < length) {
    const c = Math.floor(rand() * p.pool);
    if (unique && items.includes(c)) continue;
    if (items.length && items[items.length - 1] === c) continue;
    items.push(c);
  }
  return items;
}

export function expectedResponse(t: Pick<RecallTrial, "items" | "order">) {
  return t.order === "reverse" ? [...t.items].reverse() : t.items;
}

/** Next length given the procedure; null when the session is over. */
export function nextLength(history: TrialRecord[], p: RecallParams): number | null {
  if (p.procedure === "staircase") {
    if (history.length >= p.staircaseTrials) return null;
    if (history.length === 0) return p.startLength;
    const last = history[history.length - 1];
    const len = (last.level ?? p.startLength) + (last.correct ? 1 : -1);
    return Math.min(p.maxLength, Math.max(2, len));
  }
  const length = p.startLength + Math.floor(history.length / 2);
  if (history.length >= 2 && history.length % 2 === 0) {
    const pair = history.slice(-2);
    if (!pair.some((r) => r.correct)) return null;
  }
  return length > p.maxLength ? null : length;
}

export function makeRecallLogic(
  params: (level: DifficultyLevel, variant: string | undefined, options: ExerciseOptions) => RecallParams,
): RecallLogic {
  return {
    kind: "recall",
    params,
    next(history, p, seed) {
      const length = nextLength(history, p);
      if (length === null) return null;
      return {
        index: history.length,
        length,
        items: recallItems(length, p, substream(seed, history.length)),
        order: p.order,
        presentation: p.presentation,
        itemMs: p.itemMs,
        gapMs: p.gapMs,
      };
    },
    practice(p, seed) {
      const length = Math.max(2, p.startLength - 1);
      return [0, 1].map((i) => ({
        index: i,
        length,
        items: recallItems(length, p, substream(seed, 99, i)),
        order: p.order,
        presentation: p.presentation,
        itemMs: p.itemMs,
        gapMs: p.gapMs,
      }));
    },
    score: scoreRecall,
  };
}

/** Record for one recall trial. `response` in tap order. */
export function recallRecord(t: RecallTrial, response: number[], rtMs: number, input?: InputSource): TrialRecord {
  const expected = expectedResponse(t);
  const correct =
    t.order === "any"
      ? response.length === expected.length && expected.every((x) => response.includes(x))
      : response.length === expected.length && expected.every((x, i) => response[i] === x);
  return {
    index: t.index,
    block: 0,
    condition: `length-${t.length}`,
    stimulus: t.items.join("-"),
    stimulusData: { items: [...t.items], order: t.order, presentation: t.presentation, length: t.length },
    responseMode: "recall",
    scored: true,
    expected: expected.join("-"),
    response: response.join("-"),
    correct,
    rtMs: Math.round(rtMs),
    outcome: correct ? "correct" : "incorrect",
    level: t.length,
    ...(input ? { input } : {}),
  };
}

const parse = (s: string | null) => (s ? s.split("-").map(Number) : []);

export function scoreRecall(records: TrialRecord[], p: RecallParams): Scored {
  const correctTrials = records.filter((r) => r.correct);
  const span = correctTrials.length ? Math.max(...correctTrials.map((r) => r.level ?? 0)) : 0;
  let itemsRight = 0;
  let itemsTotal = 0;
  let orderErrors = 0;
  let itemErrors = 0;
  const posRight: number[] = [];
  const posTotal: number[] = [];
  for (const r of records) {
    const exp = parse(r.expected);
    const res = parse(r.response);
    exp.forEach((x, i) => {
      itemsTotal += 1;
      posTotal[i] = (posTotal[i] ?? 0) + 1;
      const ok = p.order === "any" ? res.includes(x) : res[i] === x;
      if (ok) {
        itemsRight += 1;
        posRight[i] = (posRight[i] ?? 0) + 1;
      } else if (p.order !== "any") {
        if (res.includes(x)) orderErrors += 1;
        else itemErrors += 1;
      }
    });
  }
  const positions: Record<string, number> = {};
  posTotal.forEach((t, i) => {
    if (t >= 2) positions[`pos${i + 1}`] = (posRight[i] ?? 0) / t;
  });
  const threshold = p.procedure === "staircase" ? Math.round(mean(records.slice(-8).map((r) => r.level ?? 0)) * 10) / 10 : 0;
  return {
    primaryMetric: p.procedure === "staircase" ? "threshold" : "span",
    // Shared definition: correct ÷ scored trials. Item-level accuracy is metrics.itemAccuracy.
    accuracy: trialAccuracy(records),
    metrics: {
      span,
      totalScore: span * correctTrials.length,
      correctTrials: correctTrials.length,
      trials: records.length,
      itemAccuracy: itemsTotal ? itemsRight / itemsTotal : 0,
      ...(p.order !== "any" ? { orderErrors, itemErrors } : {}),
      ...(p.procedure === "staircase" ? { threshold } : {}),
      ...positions,
    },
  };
}

export const memoryGrid = makeRecallLogic((level, variant, options) => {
  const v = variant ?? "forward";
  const speed = SPEED[options.speed ?? "standard"] ?? 1;
  const base = {
    order: (v === "reverse" ? "reverse" : v === "pattern" ? "any" : "forward") as RecallOrder,
    presentation: (v === "pattern" ? "simultaneous" : "sequential") as RecallParams["presentation"],
    allowRepeats: false,
    staircaseTrials: 14,
  };
  const make = (grid: number, start: number, itemMs: number, gapMs: number, procedure: RecallParams["procedure"]) => ({
    ...base,
    pool: grid * grid,
    gridSize: grid,
    startLength: start,
    maxLength: Math.min(grid * grid - 1, 10),
    itemMs: Math.round(itemMs * speed),
    gapMs: Math.round(gapMs * speed),
    procedure,
  });
  if (level === "beginner") return make(3, 2, 1000, 250, "kessels");
  if (level === "advanced") return make(5, 4, 600, 200, "kessels");
  if (level === "adaptive") return make(4, 3, 800, 200, "staircase");
  return make(4, 3, 800, 200, "kessels");
});

export const sequenceRecall = makeRecallLogic((level) => {
  const make = (pool: number, start: number, itemMs: number, gapMs: number, procedure: RecallParams["procedure"]): RecallParams => ({
    pool,
    gridSize: 0,
    startLength: start,
    maxLength: 10,
    itemMs,
    gapMs,
    order: "forward",
    presentation: "sequential",
    procedure,
    staircaseTrials: 14,
    allowRepeats: true,
  });
  if (level === "beginner") return make(4, 3, 900, 250, "kessels");
  if (level === "advanced") return make(9, 5, 600, 200, "kessels");
  if (level === "adaptive") return make(6, 4, 750, 250, "staircase");
  return make(6, 4, 750, 250, "kessels");
});

/** For the pattern variant, presentation time scales with the number of cells. */
export function patternShowMs(t: RecallTrial) {
  return Math.min(t.itemMs + t.length * 300, 4000);
}
