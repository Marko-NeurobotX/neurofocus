import { optionsFromConfigKey } from "@/domain/exercises";
import type {
  AppData,
  DistractionEvent,
  ExerciseId,
  ExerciseResult,
  FocusSession,
  JsonValue,
  ParamValue,
  ProgramRun,
  ResponseMode,
  TrialOutcome,
  TrialRecord,
} from "@/domain/types";
import { outcomeFor, trialAccuracy } from "@/lib/exercises/engine";
import { uuidFromLegacyId } from "@/lib/utils";

/**
 * Versioned migrations for stored data. Each step is pure, deterministic and
 * idempotent: running it twice yields the same output, and ids are remapped
 * with a stable hash so references (session → interruptions, programme → steps)
 * stay valid. The storage adapter never deletes the source data.
 *
 *   v1 (phase 1): exercise results had only score/details.
 *   v2 (phase 2): trial-level results, configKey, non-UUID ids.
 *   v3 (now):     UUID ids, taskVersion, difficulty.options, structured stimulus
 *                 data, one outcome vocabulary, accuracy = correct ÷ scored trials.
 */

/* ---------- v1 → v2 (exercise results only) ---------- */

interface V1Result {
  id: string;
  source: "user" | "demo";
  exerciseId: ExerciseId;
  completedAt: string;
  score: number;
  accuracy: number;
  meanReactionMs?: number;
  details?: Record<string, number>;
}

/** Shape of a schema-2 result, as stored by phase 2. */
export interface V2Result extends Omit<ExerciseResult, "schemaVersion" | "taskVersion" | "difficulty" | "trials" | "context"> {
  schemaVersion: 2;
  difficulty: { level: ExerciseResult["difficulty"]["level"]; params: Record<string, ParamValue> };
  trials: (Omit<TrialRecord, "responseMode" | "scored" | "outcome" | "stimulusData"> & { outcome?: TrialOutcome })[];
}

/**
 * Phase-1 results had no trials or configuration. They are kept under a
 * "legacy" config key so they are never compared with later results.
 */
export function migrateV1Result(raw: unknown): V2Result {
  const r = raw as V1Result & Partial<V2Result>;
  if (r.schemaVersion === 2) return r as V2Result;
  const details = r.details ?? {};
  const metrics: Record<string, number> =
    r.exerciseId === "memory-grid"
      ? { span: details.span ?? r.score, itemAccuracy: r.accuracy }
      : r.exerciseId === "stroop"
        ? { accuracy: r.accuracy, rtCongruent: details.congruentRt ?? 0, rtIncongruent: details.incongruentRt ?? 0 }
        : { accuracy: r.accuracy, commissions: details.commissions ?? 0, omissions: details.omissions ?? 0, medianGoRt: r.meanReactionMs ?? 0 };
  return {
    id: r.id,
    schemaVersion: 2,
    source: r.source,
    exerciseId: r.exerciseId,
    sessionId: r.id,
    difficulty: { level: "intermediate", params: {} },
    configKey: `${r.exerciseId}|legacy|v1|-`,
    seed: 0,
    startedAt: r.completedAt,
    completedAt: r.completedAt,
    durationMs: 0,
    interruptions: 0,
    trials: [],
    metrics,
    primaryMetric: r.exerciseId === "memory-grid" ? "span" : "accuracy",
    accuracy: r.accuracy,
    ...(r.meanReactionMs ? { medianRtMs: r.meanReactionMs } : {}),
  };
}

/* ---------- v2 → v3 ---------- */

const DETECTION: ExerciseId[] = ["sustained-attention", "go-no-go", "n-back"];
const RECALL: ExerciseId[] = ["memory-grid", "sequence-recall"];

export function responseModeOf(id: ExerciseId): ResponseMode {
  if (RECALL.includes(id)) return "recall";
  return DETECTION.includes(id) ? "detection" : "choice";
}

/** Best-effort structured data from a v2 label ("k=v;k=v", or "1-2-3" for recall). */
export function parseLabel(label: string, mode: ResponseMode): { [key: string]: JsonValue } {
  if (mode === "recall") return { items: label ? label.split("-").map(Number) : [] };
  const out: { [key: string]: JsonValue } = {};
  for (const part of label.split(";")) {
    const [k, v] = part.split("=");
    if (v === undefined) {
      if (k) out.tag = k;
      continue;
    }
    const n = Number(v);
    out[k] = v === "-" ? null : v !== "" && !Number.isNaN(n) ? n : v;
  }
  return out;
}

function toV3Trial(t: V2Result["trials"][number], exerciseId: ExerciseId): TrialRecord {
  const mode = responseModeOf(exerciseId);
  const scored = !(exerciseId === "n-back" && t.condition === "filler");
  const outcome: TrialOutcome =
    mode === "recall" ? (t.correct ? "correct" : "incorrect") : outcomeFor(mode, t.expected, t.response);
  return { ...t, stimulusData: parseLabel(t.stimulus, mode), responseMode: mode, scored, outcome };
}

export function migrateResultV2toV3(r: V2Result | ExerciseResult, ids: (id: string) => string): ExerciseResult {
  if (r.schemaVersion === 3) return r;
  const trials = r.trials.map((t) => toV3Trial(t, r.exerciseId));
  return {
    ...r,
    id: ids(r.id),
    sessionId: ids(r.sessionId),
    schemaVersion: 3,
    taskVersion: 1,
    difficulty: { ...r.difficulty, options: optionsFromConfigKey(r.configKey) },
    trials,
    // Same definition as new results; legacy results without trials keep their stored value.
    accuracy: trials.length ? trialAccuracy(trials) : r.accuracy,
  };
}

/** Converts a full v2 document (or a v1 one already mapped to v2 results) to v3. */
export function migrateDataV2toV3(data: Omit<AppData, "exerciseResults"> & { exerciseResults: (V2Result | ExerciseResult)[] }): AppData {
  const ids = (id: string) => uuidFromLegacyId(id);
  const sessions: FocusSession[] = data.sessions.map((s) => ({ ...s, id: ids(s.id) }));
  const distractions: DistractionEvent[] = data.distractions.map((d) => ({
    ...d,
    id: ids(d.id),
    ...(d.sessionId ? { sessionId: ids(d.sessionId) } : {}),
  }));
  const exerciseResults = data.exerciseResults.map((r) => migrateResultV2toV3(r, ids));
  const programRuns: ProgramRun[] = data.programRuns.map((p) => ({
    ...p,
    id: ids(p.id),
    completed: p.completed.map((c) => (c === null ? null : ids(c))),
  }));
  return { ...data, sessions, distractions, exerciseResults, programRuns };
}
