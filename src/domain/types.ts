/**
 * Domain types shared by UI, business logic and data adapters.
 * These shapes are the contract a future backend must honour.
 */

/** Where a record came from. Demo records are generated fixtures, never user data. */
export type DataSource = "user" | "demo";

export type ISODateString = string;

export type GoalId =
  | "study"
  | "deep-work"
  | "less-scrolling"
  | "attention-practice"
  | "better-breaks";

export interface Profile {
  name: string;
  goals: GoalId[];
  onboardedAt: ISODateString | null;
}

export type TriggerId =
  | "notification"
  | "phone-urge"
  | "social"
  | "thought"
  | "person"
  | "noise"
  | "boredom"
  | "fatigue"
  | "stress"
  | "avoidance";

export type TriggerOrigin = "internal" | "external";

/** A moment attention was pulled away, either during focus or in daily life. */
export interface DistractionEvent {
  id: string;
  source: DataSource;
  at: ISODateString;
  trigger: TriggerId;
  /** "interruption" = logged inside a focus session, "urge" = logged in Digital Balance. */
  kind: "interruption" | "urge";
  sessionId?: string;
  /** Seconds of focused time elapsed when the interruption was logged. */
  offsetSeconds?: number;
  /** For urges: did the person act on it? */
  outcome?: "resisted" | "gave-in";
  /** 1 (faint) – 5 (strong). Urges only. */
  intensity?: 1 | 2 | 3 | 4 | 5;
  note?: string;
}

export type FocusRating = "hard" | "okay" | "good";

export interface FocusSession {
  id: string;
  source: DataSource;
  goal: string;
  plannedMinutes: number;
  startedAt: ISODateString;
  endedAt: ISODateString;
  focusedSeconds: number;
  /** completed = timer reached zero; ended-early = user finished before time ran out. */
  status: "completed" | "ended-early";
  rating?: FocusRating;
}

export type ExerciseId =
  | "stroop"
  | "visual-search"
  | "sustained-attention"
  | "memory-grid"
  | "n-back"
  | "sequence-recall"
  | "go-no-go"
  | "task-switching"
  | "flanker"
  | "symbol-matching"
  | "rule-shift"
  | "pattern-recognition";

export type ExerciseCategory = "attention" | "memory" | "control" | "speed";

/** How closely an exercise follows a published experimental procedure. See docs/research-framework.md. */
export type EvidenceClass = "established" | "inspired" | "exploratory";

export type DifficultyLevel = "beginner" | "intermediate" | "advanced" | "adaptive";

export type ParamValue = number | string | boolean;

/** One presented trial, as recorded. Enough to re-score a session later. */
export interface TrialRecord {
  index: number;
  block: number;
  condition: string;
  /** Compact, human-readable description of the stimulus, e.g. "word=red;ink=blue". */
  stimulus: string;
  /** Correct response key; null when the correct behaviour is to withhold. */
  expected: string | null;
  response: string | null;
  correct: boolean;
  /** Milliseconds from stimulus onset to response; null when there was no response. */
  rtMs: number | null;
  outcome?: "hit" | "miss" | "false-alarm" | "correct-rejection";
  /** Response faster than the anticipation cutoff; excluded from RT statistics. */
  anticipation?: boolean;
  /** Value of the adaptive parameter when this trial ran. */
  level?: number;
}

export interface ExerciseResult {
  id: string;
  schemaVersion: 2;
  source: DataSource;
  exerciseId: ExerciseId;
  /** Groups results recorded within one sitting (e.g. one programme run). */
  sessionId: string;
  variant?: string;
  difficulty: { level: DifficultyLevel; params: Record<string, ParamValue> };
  /** Results are only compared with others that share this key. */
  configKey: string;
  seed: number;
  startedAt: ISODateString;
  completedAt: ISODateString;
  durationMs: number;
  interruptions: number;
  trials: TrialRecord[];
  metrics: Record<string, number>;
  primaryMetric: string;
  /** 0–1 */
  accuracy: number;
  medianRtMs?: number;
}

export type ProgramId = "daily-focus" | "memory-control" | "deep-work-prep" | "balanced";

export type ProgramStep =
  | { kind: "exercise"; exerciseId: ExerciseId; level: DifficultyLevel; variant?: string }
  | { kind: "focus"; minutes: number };

export interface ProgramRun {
  id: string;
  programId: ProgramId;
  startedAt: ISODateString;
  steps: ProgramStep[];
  /** Result or session id per step, null while pending. */
  completed: (string | null)[];
  completedAt?: ISODateString;
  abandonedAt?: ISODateString;
}

export type ThemePreference = "system" | "light" | "dark";
export type MotionPreference = "system" | "reduce" | "full";
export type TextSize = "default" | "large";
export type Locale = "me" | "en";

export interface Preferences {
  theme: ThemePreference;
  motion: MotionPreference;
  textSize: TextSize;
  highContrast: boolean;
  locale: Locale;
  showDemoData: boolean;
  defaultFocusMinutes: number;
  /** Replace colour with fill patterns wherever colour is incidental to an exercise. */
  stimulusPatterns: boolean;
}

/** Everything the app persists. Mirrors what a backend "me" endpoint would return. */
export interface AppData {
  profile: Profile;
  preferences: Preferences;
  sessions: FocusSession[];
  distractions: DistractionEvent[];
  exerciseResults: ExerciseResult[];
  programRuns: ProgramRun[];
}
