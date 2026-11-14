import type { ExerciseId, ExerciseResult } from "@/domain/types";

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

/**
 * Phase-1 results had no trials or configuration. They are kept under a
 * "legacy" config key so they are never compared with phase-2 results.
 */
export function migrateV1Result(raw: unknown): ExerciseResult {
  const r = raw as V1Result & Partial<ExerciseResult>;
  if (r.schemaVersion === 2) return r as ExerciseResult;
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
