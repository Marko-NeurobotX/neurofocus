import type { GoalId, Preferences, Profile, TriggerId, TriggerOrigin } from "./types";

/** Labels live in i18n; the catalog only holds stable ids and structural facts. */

export const GOAL_IDS: GoalId[] = [
  "study",
  "deep-work",
  "less-scrolling",
  "attention-practice",
  "better-breaks",
];

export const TRIGGERS: { id: TriggerId; origin: TriggerOrigin }[] = [
  { id: "notification", origin: "external" },
  { id: "phone-urge", origin: "internal" },
  { id: "social", origin: "internal" },
  { id: "thought", origin: "internal" },
  { id: "person", origin: "external" },
  { id: "noise", origin: "external" },
  { id: "boredom", origin: "internal" },
  { id: "fatigue", origin: "internal" },
  { id: "stress", origin: "internal" },
  { id: "avoidance", origin: "internal" },
];

export const TRIGGER_IDS = TRIGGERS.map((t) => t.id);

export const FOCUS_PRESETS = [15, 25, 45, 60] as const;
export const FOCUS_MIN_MINUTES = 5;
export const FOCUS_MAX_MINUTES = 120;

export const DEFAULT_PREFERENCES: Preferences = {
  theme: "system",
  motion: "system",
  textSize: "default",
  highContrast: false,
  locale: "me",
  showDemoData: true,
  defaultFocusMinutes: 25,
  stimulusPatterns: false,
};

export const EMPTY_PROFILE: Profile = { name: "", goals: [], onboardedAt: null };
