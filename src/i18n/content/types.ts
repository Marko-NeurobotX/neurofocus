import type { DifficultyLevel } from "@/domain/types";

export type MetricUnit = "ms" | "pct" | "count" | "perMin" | "msPerItem" | "n" | "items" | "pp" | "ratio";

export interface MetricCopy {
  label: string;
  unit: MetricUnit;
  /** Which direction counts as better, for history arrows. Omit when neither is "better". */
  better?: "higher" | "lower";
  help?: string;
}

/** Everything a user reads about one exercise. One object per locale. */
export interface ExerciseCopy {
  title: string;
  summary: string;
  constructs: string;
  purpose: string;
  steps: string[];
  levels: Partial<Record<DifficultyLevel, string>>;
  adaptiveRule?: string;
  noAdaptiveReason?: string;
  variants?: Record<string, { label: string; body: string }>;
  options?: {
    timed?: { label: string; body: string };
    speed?: { label: string; choices: Record<string, string> };
    shapeOnly?: { label: string; body: string };
  };
  responses?: Record<string, string>;
  metrics: Record<string, MetricCopy>;
  /** Deterministic, non-clinical reading of the result. */
  interpret: (m: Record<string, number>) => string[];
  science: {
    measures: string;
    paradigm: string;
    stimuli: string;
    canTell: string;
    cannotTell: string;
  };
  note?: string;
}
