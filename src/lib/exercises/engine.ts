import type { DifficultyLevel, InputSource, JsonValue, ParamValue, ResponseMode, TrialOutcome, TrialRecord } from "@/domain/types";
import type { ExerciseOptions } from "@/domain/exercises";
import { ANTICIPATION_MS } from "./metrics";

/** One trial to present. All timing is explicit and in milliseconds. */
export interface Trial<S = unknown> {
  condition: string;
  stimulus: S;
  /** Compact description stored with the record. */
  label: string;
  /** Structured stimulus parameters stored with the record (schema v3). */
  data: { [key: string]: JsonValue };
  /** Defaults to "choice". Respond/withhold tasks use "detection". */
  responseMode?: Exclude<ResponseMode, "recall">;
  /** Defaults to true. False for fillers that never count. */
  scored?: boolean;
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

/**
 * One outcome vocabulary per response mode:
 * detection → hit / miss / false-alarm / correct-rejection; choice → correct / incorrect / timeout.
 */
export function outcomeFor(mode: ResponseMode, expected: string | null, response: string | null): TrialOutcome {
  const responded = response !== null;
  if (mode === "detection") {
    if (expected === null) return responded ? "false-alarm" : "correct-rejection";
    if (!responded) return "miss";
    // A key other than the target key is not a signal-detection event; it stays out of hit/FA counts.
    return response === expected ? "hit" : "incorrect";
  }
  if (!responded) return "timeout";
  return response === expected ? "correct" : "incorrect";
}

/** Turns a presented trial and the user's response into a record. */
export function recordTrial(
  trial: Trial,
  index: number,
  response: string | null,
  rtMs: number | null,
  input?: InputSource,
): TrialRecord {
  const responded = response !== null;
  const mode = trial.responseMode ?? "choice";
  const correct = trial.expected === null ? !responded : response === trial.expected;
  const rec: TrialRecord = {
    index,
    block: trial.block,
    condition: trial.condition,
    stimulus: trial.label,
    stimulusData: trial.data,
    responseMode: mode,
    scored: trial.scored ?? true,
    expected: trial.expected,
    response,
    correct,
    rtMs: responded && rtMs !== null ? Math.round(rtMs) : null,
    outcome: outcomeFor(mode, trial.expected, response),
  };
  if (responded && rtMs !== null && rtMs < ANTICIPATION_MS) rec.anticipation = true;
  if (trial.level !== undefined) rec.level = trial.level;
  if (responded && input) rec.input = input;
  return rec;
}

/** Correct ÷ scored trials — the single definition of `ExerciseResult.accuracy`. */
export function trialAccuracy(records: TrialRecord[]) {
  const scored = records.filter((r) => r.scored !== false);
  return scored.length ? scored.filter((r) => r.correct).length / scored.length : 0;
}

/** Jittered interval drawn deterministically. */
export function jitter(rand: () => number, min: number, max: number) {
  return Math.round(min + rand() * (max - min));
}
