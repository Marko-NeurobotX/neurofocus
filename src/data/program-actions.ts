import { dayKey } from "@/lib/dates";
import type { ExerciseId, ProgramId, ProgramRun } from "@/domain/types";
import { programSteps } from "@/domain/programs";
import { createId } from "@/lib/utils";
import { appStore } from "./store";

/** The unfinished programme run started today, if any. */
// The clock is read only when there are runs, so prerendering (no data yet) never touches it.
export function activeProgramRun(runs: ProgramRun[], now?: Date): ProgramRun | null {
  if (runs.length === 0) return null;
  const today = dayKey(now ?? new Date());
  return runs.find((r) => !r.completedAt && !r.abandonedAt && dayKey(r.startedAt) === today) ?? null;
}

export function completedToday(runs: ProgramRun[], id: ProgramId, now?: Date) {
  if (runs.length === 0) return false;
  const today = dayKey(now ?? new Date());
  return runs.some((r) => r.programId === id && r.completedAt && dayKey(r.completedAt) === today);
}

export function nextStepIndex(run: ProgramRun) {
  return run.completed.findIndex((c) => c === null);
}

/** Index of the pending step for this exercise in the active run, or -1. */
export function stepFor(run: ProgramRun | null, exerciseId: ExerciseId) {
  if (!run) return -1;
  const i = nextStepIndex(run);
  const step = run.steps[i];
  return step && step.kind === "exercise" && step.exerciseId === exerciseId ? i : -1;
}

export const programActions = {
  /** Creates and stores a run. Resolves to null when it could not be saved. */
  async start(programId: ProgramId): Promise<ProgramRun | null> {
    const steps = programSteps(programId, new Date());
    const run: ProgramRun = { id: createId("p"), programId, startedAt: new Date().toISOString(), steps, completed: steps.map(() => null) };
    const result = await appStore.actions.saveProgramRun(run);
    return result.ok ? run : null;
  },
  completeStep(run: ProgramRun, index: number, ref: string) {
    const completed = run.completed.map((c, i) => (i === index ? ref : c));
    const done = completed.every((c) => c !== null);
    const next: ProgramRun = { ...run, completed, ...(done ? { completedAt: new Date().toISOString() } : {}) };
    return appStore.actions.saveProgramRun(next);
  },
  abandon(run: ProgramRun) {
    return appStore.actions.saveProgramRun({ ...run, abandonedAt: new Date().toISOString() });
  },
};
