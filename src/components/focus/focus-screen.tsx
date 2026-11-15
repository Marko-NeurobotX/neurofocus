"use client";

import { Flag, Pause, Play, RotateCcw } from "lucide-react";
import { useEffect, useState } from "react";
import { AttentionRing } from "@/components/attention/attention-ring";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/misc";
import { useActiveFocus, useAppState, useMessages, useNow } from "@/data/hooks";
import { focusActions } from "@/data/focus-actions";
import type { FocusSession } from "@/domain/types";
import { formatClock } from "@/lib/dates";
import { elapsedMs, isOver, isPaused, plannedMs, remainingMs, type ActiveFocus } from "@/lib/focus/timer";
import { FocusSetup } from "./focus-setup";
import { FocusSummary, SavedSummary } from "./focus-summary";
import { DistractionDialog } from "./distraction-dialog";

export function FocusScreen() {
  const { ready } = useAppState();
  const active = useActiveFocus();
  const [saved, setSaved] = useState<FocusSession | null>(null);
  const now = useNow(1000, !!active && !isPaused(active));

  if (!ready) {
    return (
      <div className="flex flex-col gap-6" aria-busy>
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-6 w-96 max-w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }
  if (saved && !active) return <SavedSummary session={saved} onAgain={() => setSaved(null)} />;
  if (!active) return <FocusSetup />;
  if (isOver(active, now)) return <FocusSummary active={active} now={now} onSaved={(s) => setSaved(s)} />;
  return <FocusRunning active={active} now={now} />;
}

function FocusRunning({ active, now }: { active: ActiveFocus; now: number }) {
  const m = useMessages();
  const [logOpen, setLogOpen] = useState(false);
  const [resetOpen, setResetOpen] = useState(false);
  const [status, setStatus] = useState("");
  const paused = isPaused(active);
  const remaining = remainingMs(active, now) / 1000;
  const total = plannedMs(active);
  const clock = formatClock(remaining);
  const markers = active.interruptions.map((i) => (i.offsetSeconds * 1000) / total);

  // Live countdown in the tab title; the page's own title comes back on unmount.
  useEffect(() => {
    const original = document.title;
    return () => {
      document.title = original;
    };
  }, []);
  useEffect(() => {
    document.title = `${clock} – ${m.nav.focusLong}`;
  }, [clock, m.nav.focusLong]);

  // Keyboard: Space toggles pause, D opens the distraction log.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (logOpen || resetOpen || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement;
      if (target.closest("input, textarea, select, [contenteditable=true]")) return;
      // Space on a focused button or link keeps its native meaning.
      if (e.key === " " && target.closest("button, a")) return;
      if (e.key === " ") {
        e.preventDefault();
        if (paused) focusActions.resume();
        else focusActions.pause();
      } else if (e.key === "d" || e.key === "D") {
        e.preventDefault();
        setLogOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [logOpen, resetOpen, paused]);

  return (
    <div className="flex flex-col items-center gap-8 pb-4">
      <div className="flex w-full max-w-xl flex-col items-center gap-2 text-center">
        <p className="text-sm text-ink-muted">{m.focus.goalLabel}</p>
        <h1 className="text-xl font-semibold leading-snug md:text-2xl">{active.goal || m.focus.noGoal}</h1>
      </div>

      <AttentionRing
        elapsed={elapsedMs(active, now) / total}
        markers={markers}
        dimmed={paused}
        label={m.focus.ringLabel(clock, active.plannedMinutes)}
        className="max-w-[min(420px,80vw)]"
      >
        <span
          className="tnum text-[3.5rem] font-semibold leading-none tracking-[-0.03em] md:text-[4.75rem]"
          aria-hidden
        >
          {clock}
        </span>
        <span className="mt-3 text-sm text-ink-muted">{paused ? m.focus.paused : m.focus.remaining}</span>
      </AttentionRing>

      <p className="text-sm text-ink-muted" aria-live="polite">
        {status || m.focus.loggedSoFar(active.interruptions.length)}
      </p>

      <div className="flex w-full max-w-md flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          {paused ? (
            <Button size="lg" onClick={focusActions.resume}>
              <Play aria-hidden />
              {m.focus.resume}
            </Button>
          ) : (
            <Button size="lg" variant="secondary" onClick={focusActions.pause}>
              <Pause aria-hidden />
              {m.focus.pause}
            </Button>
          )}
          <Button size="lg" variant="secondary" onClick={() => setLogOpen(true)} aria-keyshortcuts="d">
            <span aria-hidden className="size-2 rounded-full bg-reed" />
            {m.focus.logDistraction}
          </Button>
        </div>
        <div className="flex items-center justify-center gap-1">
          <Button variant="quiet" size="sm" onClick={() => setResetOpen(true)}>
            <RotateCcw aria-hidden />
            {m.focus.reset}
          </Button>
          <Button variant="quiet" size="sm" onClick={focusActions.finish}>
            <Flag aria-hidden />
            {m.focus.finish}
          </Button>
        </div>
        <p className="hidden text-center text-xs text-ink-muted md:block">
          {m.focus.shortcutPause}. {m.focus.logShortcut}.
        </p>
      </div>

      <DistractionDialog
        open={logOpen}
        onClose={() => setLogOpen(false)}
        onLog={(trigger, note) => {
          focusActions.log(trigger, note);
          setLogOpen(false);
          setStatus(m.focus.distractionSaved(m.triggers[trigger]));
          window.setTimeout(() => setStatus(""), 4000);
        }}
      />

      <Dialog
        open={resetOpen}
        onClose={() => setResetOpen(false)}
        title={m.focus.resetTitle}
        description={m.focus.resetBody}
        closeLabel={m.common.close}
      >
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={() => setResetOpen(false)}>
            {m.common.cancel}
          </Button>
          <Button
            variant="danger"
            onClick={() => {
              setResetOpen(false);
              focusActions.discard();
            }}
          >
            {m.focus.resetConfirm}
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
