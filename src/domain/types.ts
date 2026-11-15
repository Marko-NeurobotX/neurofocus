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

/** JSON-serialisable value, for structured stimulus descriptions. */
export type JsonValue = string | number | boolean | null | JsonValue[] | { [key: string]: JsonValue };

/**
 * How a trial is answered, which fixes the outcome vocabulary:
 * - "choice": pick one of several responses (outcomes: correct / incorrect / timeout)
 * - "detection": respond or withhold (outcomes: hit / miss / false-alarm / correct-rejection)
 * - "recall": reproduce a sequence (outcomes: correct / incorrect)
 */
export type ResponseMode = "choice" | "detection" | "recall";

export type TrialOutcome = "hit" | "miss" | "false-alarm" | "correct-rejection" | "correct" | "incorrect" | "timeout";

export type InputSource = "keyboard" | "mouse" | "touch" | "pen";

/** One presented trial, as recorded. Enough to re-score a session later. */
export interface TrialRecord {
  index: number;
  block: number;
  condition: string;
  /** Compact, human-readable description, e.g. "word=red;ink=blue". Kept for display and v2 compatibility. */
  stimulus: string;
  /** Structured stimulus parameters (schema v3). Scoring prefers this over parsing `stimulus`. */
  stimulusData?: { [key: string]: JsonValue };
  responseMode: ResponseMode;
  /** False for warm-up/filler trials that never count (e.g. the first n of an n-back block). */
  scored: boolean;
  /** Correct response key; null when the correct behaviour is to withhold. */
  expected: string | null;
  response: string | null;
  correct: boolean;
  /** Milliseconds from stimulus onset to response; null when there was no response. */
  rtMs: number | null;
  outcome: TrialOutcome;
  /** Response faster than the anticipation cutoff; excluded from RT statistics. */
  anticipation?: boolean;
  /** Value of the adaptive parameter when this trial ran. */
  level?: number;
  /** Device used for the response. */
  input?: InputSource;
}

/** Environment a result was recorded in. Reaction times are only comparable within similar contexts. */
export interface ResultContext {
  /** IANA zone, e.g. "Europe/Podgorica", for server-side day bucketing. */
  timezone: string;
  /** Minutes east of UTC at completion time. */
  tzOffsetMinutes: number;
  locale: string;
  /** Dominant input during the run; "mixed" when no source exceeded 80 % of responses. */
  inputMethod: InputSource | "mixed" | "none";
  viewport: { width: number; height: number };
  devicePixelRatio: number;
  reducedMotion: boolean;
  userAgent: string;
  appVersion: string;
}

export const RESULT_SCHEMA_VERSION = 3;

export interface ExerciseResult {
  /** UUID. Also the idempotency key when the result is sent to a server. */
  id: string;
  schemaVersion: 3;
  /** Version of the task's generation and scoring code (see TASK_VERSIONS). */
  taskVersion: number;
  source: DataSource;
  exerciseId: ExerciseId;
  /** UUID grouping results recorded within one sitting (a programme run, or a single exercise). */
  sessionId: string;
  variant?: string;
  /** level + generated params + the user-facing options that produced them. */
  difficulty: { level: DifficultyLevel; params: Record<string, ParamValue>; options: Record<string, ParamValue> };
  /** Results are only compared with others that share this key. */
  configKey: string;
  seed: number;
  /** ISO-8601 UTC timestamps. */
  startedAt: ISODateString;
  completedAt: ISODateString;
  /** Active time, excluding pauses. */
  durationMs: number;
  interruptions: number;
  trials: TrialRecord[];
  metrics: Record<string, number>;
  primaryMetric: string;
  /** Correct ÷ scored trials (0–1). Item-level accuracy, where relevant, lives in metrics. */
  accuracy: number;
  /** Median RT of correct, scored, non-anticipation responses. Absent for untimed recall tasks. */
  medianRtMs?: number;
  context?: ResultContext;
  /**
   * Server-side fields, present on results read back from the account (never sent by the client):
   * whether the server re-scored the trials and agreed, and how many trials are stored.
   */
  validation?: ResultValidation;
  trialCount?: number;
}

/** Technical scoring check by the server: "verified" = re-scored and equal; "unverified" = no server scorer for this exercise version (all 12 v1 exercises have one). */
export interface ResultValidation {
  status: "verified" | "mismatch" | "unverified";
  notes?: string[];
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
