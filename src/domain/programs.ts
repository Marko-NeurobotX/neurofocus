import type { ExerciseCategory, ExerciseId, ProgramId, ProgramStep } from "./types";

const ROTATION: Record<ExerciseCategory, ExerciseId[]> = {
  attention: ["stroop", "visual-search", "sustained-attention"],
  memory: ["memory-grid", "n-back", "sequence-recall"],
  control: ["go-no-go", "task-switching", "flanker"],
  speed: ["symbol-matching", "rule-shift", "pattern-recognition"],
};

export const PROGRAM_IDS: ProgramId[] = ["daily-focus", "memory-control", "deep-work-prep", "balanced"];

/** Day number since epoch in local time; drives the deterministic rotation. */
export function dayIndex(date: Date) {
  const local = Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
  return Math.floor(local / 86_400_000);
}

export function programSteps(id: ProgramId, date: Date): ProgramStep[] {
  switch (id) {
    case "daily-focus":
      return [
        { kind: "exercise", exerciseId: "flanker", level: "intermediate" },
        { kind: "exercise", exerciseId: "visual-search", level: "intermediate" },
        { kind: "exercise", exerciseId: "sustained-attention", level: "beginner" },
      ];
    case "memory-control":
      return [
        { kind: "exercise", exerciseId: "n-back", level: "adaptive", variant: "position" },
        { kind: "exercise", exerciseId: "go-no-go", level: "intermediate", variant: "shapes" },
        { kind: "exercise", exerciseId: "memory-grid", level: "intermediate", variant: "forward" },
      ];
    case "deep-work-prep":
      return [
        { kind: "exercise", exerciseId: "flanker", level: "beginner" },
        { kind: "exercise", exerciseId: "task-switching", level: "beginner" },
        { kind: "focus", minutes: 25 },
      ];
    case "balanced": {
      const d = dayIndex(date);
      return (Object.keys(ROTATION) as ExerciseCategory[]).map((c) => {
        const exerciseId = ROTATION[c][d % 3];
        const meta: ProgramStep = { kind: "exercise", exerciseId, level: "intermediate" };
        return meta;
      });
    }
  }
}
