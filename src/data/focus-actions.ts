import type { FocusSession, TriggerId } from "@/domain/types";
import {
  endTime,
  finishFocus,
  logInterruption,
  pauseFocus,
  resumeFocus,
  startFocus,
  toRecords,
} from "@/lib/focus/timer";
import { newId } from "@/lib/utils";
import { activeFocusStore } from "./active-focus";
import { activeProgramRun, nextStepIndex, programActions } from "./program-actions";
import { PersistError, type WriteResult } from "./errors";
import { appStore } from "./store";

export type SaveResult = (WriteResult & { ok: false }) | { ok: true; session: FocusSession; status: "saved" | "queued" };

/** Imperative focus-session commands shared by the dashboard and the focus screen. */
const update = (fn: (f: NonNullable<ReturnType<typeof activeFocusStore.getSnapshot>>) => typeof f) => {
  const current = activeFocusStore.getSnapshot();
  if (current) activeFocusStore.set(fn(current));
};

export const focusActions = {
  start(goal: string, minutes: number) {
    activeFocusStore.set(startFocus(newId(), goal, minutes, Date.now()));
  },
  pause() {
    update((f) => pauseFocus(f, Date.now()));
  },
  resume() {
    update((f) => resumeFocus(f, Date.now()));
  },
  log(trigger: TriggerId, note?: string) {
    update((f) => logInterruption(f, newId(), trigger, Date.now(), note?.trim() || undefined));
  },
  finish() {
    update((f) => finishFocus(f, Date.now()));
  },
  discard() {
    activeFocusStore.set(null);
  },
  /**
   * Saves the finished session. The running timer is cleared only after the
   * save is confirmed, so a failed write leaves the summary on screen for a retry.
   */
  async save(rating?: FocusSession["rating"]): Promise<SaveResult> {
    const current = activeFocusStore.getSnapshot();
    if (!current) return { ok: false, error: new PersistError("unknown", "No active focus session") };
    const end = endTime(current, Date.now());
    const { session, interruptions } = toRecords(current, end, rating);
    const result = await appStore.actions.addSession(session, interruptions);
    if (!result.ok) return result;
    activeFocusStore.set(null);
    // A focus session saved during a programme completes its focus step.
    const run = activeProgramRun(appStore.getSnapshot().data.programRuns);
    const idx = run ? nextStepIndex(run) : -1;
    if (run && idx > -1 && run.steps[idx].kind === "focus") await programActions.completeStep(run, idx, session.id);
    return { ok: true, session, status: result.status };
  },
};
