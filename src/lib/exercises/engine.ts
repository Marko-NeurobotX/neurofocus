import type { DifficultyLevel, ParamValue, TrialRecord } from "@/domain/types";
import type { ExerciseOptions } from "@/domain/exercises";
import { ANTICIPATION_MS } from "./metrics";

/** One trial to present. All timing is explicit and in milliseconds. */
export interface Trial<S = unknown> {
  condition: string;
  stimulus: S;
  /** Compact description stored with the record. */
  label: string;
  /** Correct response key; null = withhold. */
  expected: string | null;
  /** Cue shown before the stimulus (e.g. task-switching rule). */
  cueMs?: number;
  /** How long the stimulus stays visible; null = until response or end of window. */
  stimulusMs: number | null;
  /** Response window from stimulus onset; null = unlimited. */
  windowMs: number | null;
  /** Keep the schedule fixed even after a response (SART, n-back). */
  fixedSoa?: boolean;
  /** Blank interval after the trial. */
  itiMs: number;
  block: number;
  level?: number;
  /** Show correct/incorrect feedback after this trial (outside practice). */
  feedback?: boolean;
  /** Short message shown before this trial (e.g. "the rule changed"). */
  announce?: string;
}

export interface SessionContext {
  history: TrialRecord[];
  /** Active time elapsed in the session, excluding pauses. */
  elapsedMs: number;
}

/**
 * A trial session must be a pure function of its context: calling next() twice
 * with the same history returns the same trial. That lets the runner discard and
 * repeat an interrupted trial without changing the sequence.
 */
export interface TrialSession<S = unknown> {
  next(ctx: SessionContext): Trial<S> | null;
  /** For progress display when known in advance. */
  total?: number;
  /** Fixed-duration sessions (symbol matching). */
  timeLimitMs?: number;
}

export interface Scored {
  metrics: Record<string, number>;
  primaryMetric: string;
  accuracy: number;
  medianRtMs?: number;
}

export interface Config<P> {
  level: DifficultyLevel;
  variant?: string;
  options: ExerciseOptions;
  params: P;
}

export interface DiscreteLogic<P extends Record<string, ParamValue>, S> {
  kind: "discrete";
  params(level: DifficultyLevel, variant: string | undefined, options: ExerciseOptions): P;
  session(params: P, seed: number): TrialSession<S>;
  practice(params: P, seed: number): TrialSession<S>;
  score(records: TrialRecord[], params: P): Scored;
}

/** Wraps a pre-generated list. */
export function listSession<S>(trials: Trial<S>[]): TrialSession<S> {
  return { next: ({ history }) => trials[history.length] ?? null, total: trials.length };
}

/** Turns a presented trial and the user's response into a record. */
export function recordTrial(trial: Trial, index: number, response: string | null, rtMs: number | null): TrialRecord {
  const responded = response !== null;
  const correct = trial.expected === null ? !responded : response === trial.expected;
  let outcome: TrialRecord["outcome"];
  if (trial.expected === null) outcome = responded ? "false-alarm" : "correct-rejection";
  else if (!responded) outcome = "miss";
  else if (correct) outcome = "hit";
  const rec: TrialRecord = {
    index,
    block: trial.block,
    condition: trial.condition,
    stimulus: trial.label,
    expected: trial.expected,
    response,
    correct,
    rtMs: responded && rtMs !== null ? Math.round(rtMs) : null,
  };
  if (outcome) rec.outcome = outcome;
  if (responded && rtMs !== null && rtMs < ANTICIPATION_MS) rec.anticipation = true;
  if (trial.level !== undefined) rec.level = trial.level;
  return rec;
}

/** Jittered interval drawn deterministically. */
export function jitter(rand: () => number, min: number, max: number) {
  return Math.round(min + rand() * (max - min));
}
