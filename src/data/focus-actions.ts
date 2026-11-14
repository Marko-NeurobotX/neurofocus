import type { FocusSession, TriggerId } from "@/domain/types";
import {
  finishFocus,
  logInterruption,
  pauseFocus,
  resumeFocus,
  startFocus,
  toRecords,
} from "@/lib/focus/timer";
import { createId } from "@/lib/utils";
import { activeFocusStore } from "./active-focus";
import { activeProgramRun, nextStepIndex, programActions } from "./program-actions";
import { appStore } from "./store";

/** Imperative focus-session commands shared by the dashboard and the focus screen. */
const update = (fn: (f: NonNullable<ReturnType<typeof activeFocusStore.getSnapshot>>) => typeof f) => {
  const current = activeFocusStore.getSnapshot();
  if (current) activeFocusStore.set(fn(current));
};

export const focusActions = {
  start(goal: string, minutes: number) {
    activeFocusStore.set(startFocus(createId("s"), goal, minutes, Date.now()));
  },
  pause() {
    update((f) => pauseFocus(f, Date.now()));
  },
  resume() {
    update((f) => resumeFocus(f, Date.now()));
  },
  log(trigger: TriggerId, note?: string) {
    update((f) => logInterruption(f, createId("d"), trigger, Date.now(), note?.trim() || undefined));
  },
  finish() {
    update((f) => finishFocus(f, Date.now()));
  },
  discard() {
    activeFocusStore.set(null);
  },
  async save(rating?: FocusSession["rating"]) {
    const current = activeFocusStore.getSnapshot();
    if (!current) return null;
    const end = current.finishedAt ?? Date.now();
    const { session, interruptions } = toRecords(current, end, rating);
    activeFocusStore.set(null);
    await appStore.actions.addSession(session, interruptions);
    // A focus session saved during a programme completes its focus step.
    const run = activeProgramRun(appStore.getSnapshot().data.programRuns);
    const idx = run ? nextStepIndex(run) : -1;
    if (run && idx > -1 && run.steps[idx].kind === "focus") programActions.completeStep(run, idx, session.id);
    return session;
  },
};
