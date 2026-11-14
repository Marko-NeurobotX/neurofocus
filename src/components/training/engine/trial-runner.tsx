"use client";

import { Check, Pause, X } from "lucide-react";
import { useEffect, useLayoutEffect, useState, type ComponentType } from "react";
import { Button } from "@/components/ui/button";
import { useMessages, usePreferences } from "@/data/hooks";
import type { InputSource, TrialRecord } from "@/domain/types";
import { type Trial, type TrialSession, recordTrial } from "@/lib/exercises/engine";
import { cn } from "@/lib/utils";

export type StimulusPhase = "cue" | "stimulus" | "masked";

export interface TaskAdapter {
  Stimulus: ComponentType<{ trial: Trial; phase: StimulusPhase; patterns: boolean }>;
  Pad: ComponentType<{ trial: Trial | null; respond: (key: string, input?: InputSource) => void; disabled: boolean; patterns: boolean }>;
  /** KeyboardEvent.key → response key */
  keys: Record<string, string>;
  /** Optional legend describing the keys. */
  keyHint?: string;
  stageClass?: string;
}

export interface RunOutcome {
  records: TrialRecord[];
  interruptions: number;
  /** Responses per input device, for the result context. */
  inputs: Partial<Record<InputSource, number>>;
  startedAt: number;
  durationMs: number;
}

type View =
  | { phase: "ready" }
  | { phase: "announce"; text: string }
  | { phase: StimulusPhase; trial: Trial; n: number; responded: boolean; live?: boolean }
  | { phase: "feedback"; result: "correct" | "incorrect" | "timeout"; trial: Trial }
  | { phase: "iti"; trial: Trial | null }
  | { phase: "paused"; reason: "user" | "hidden" };

/**
 * Timing engine, kept outside React so timers never depend on render timing.
 * Stimulus onset is stamped from the first animation frame after React commits
 * the stimulus (see markOnset), with performance.now().
 */
class Runner {
  records: TrialRecord[] = [];
  interruptions = 0;
  private timers = new Set<number>();
  private trial: Trial | null = null;
  private response: { key: string; rt: number; input?: InputSource } | null = null;
  inputs: Partial<Record<InputSource, number>> = {};
  private onset = 0;
  private state: "idle" | "between" | "cue" | "awaiting-onset" | "stimulus" | "masked" | "paused" | "done" = "idle";
  private activeMs = 0;
  private runningSince: number | null = null;
  readonly startedAt = Date.now();

  constructor(
    private session: TrialSession,
    private practice: boolean,
    private onView: (v: View) => void,
    private onFinish: (o: RunOutcome) => void,
    private announceText: (key: string) => string,
  ) {}

  elapsed() {
    return this.activeMs + (this.runningSince !== null ? performance.now() - this.runningSince : 0);
  }

  private later(ms: number, fn: () => void) {
    const id = window.setTimeout(() => {
      this.timers.delete(id);
      fn();
    }, ms);
    this.timers.add(id);
  }

  private clear() {
    this.timers.forEach((id) => window.clearTimeout(id));
    this.timers.clear();
  }

  private armTimeLimit() {
    const limit = this.session.timeLimitMs;
    if (limit) this.later(Math.max(0, limit - this.elapsed()), () => this.finish());
  }

  start() {
    this.runningSince = performance.now();
    this.state = "between";
    this.onView({ phase: "ready" });
    this.later(900, () => {
      this.armTimeLimit();
      this.next();
    });
  }

  private next() {
    const t = this.session.next({ history: this.records, elapsedMs: this.elapsed() });
    if (!t) return this.finish();
    this.trial = t;
    this.response = null;
    if (t.announce) {
      this.state = "between";
      this.onView({ phase: "announce", text: this.announceText(t.announce) });
      this.later(1400, () => this.present(t));
    } else this.present(t);
  }

  private present(t: Trial) {
    if (t.cueMs) {
      this.state = "cue";
      this.onView({ phase: "cue", trial: t, n: this.records.length, responded: false });
      this.later(t.cueMs, () => this.show(t));
    } else this.show(t);
  }

  private show(t: Trial) {
    this.state = "awaiting-onset";
    this.onView({ phase: "stimulus", trial: t, n: this.records.length, responded: false });
  }

  /** Called by the view after the stimulus is committed and painted. */
  markOnset(n: number) {
    if (this.state !== "awaiting-onset" || n !== this.records.length || !this.trial) return;
    const t = this.trial;
    this.onset = performance.now();
    this.state = "stimulus";
    this.onView({ phase: "stimulus", trial: t, n: this.records.length, responded: false, live: true });
    if (t.stimulusMs !== null) {
      this.later(t.stimulusMs, () => {
        if (this.state !== "stimulus") return;
        this.state = "masked";
        this.onView({ phase: "masked", trial: t, n: this.records.length, responded: this.response !== null, live: true });
      });
    }
    if (t.windowMs !== null) this.later(t.windowMs, () => this.end());
  }

  respond(key: string, input?: InputSource) {
    if ((this.state !== "stimulus" && this.state !== "masked") || this.response || !this.trial) return;
    this.response = { key, rt: performance.now() - this.onset, input };
    if (input) this.inputs[input] = (this.inputs[input] ?? 0) + 1;
    if (this.trial.fixedSoa) {
      this.onView({ phase: this.state, trial: this.trial, n: this.records.length, responded: true, live: true });
    } else this.end();
  }

  private end() {
    if ((this.state !== "stimulus" && this.state !== "masked") || !this.trial) return;
    const t = this.trial;
    // Keep the session time limit; clear only trial timers.
    this.clear();
    this.armTimeLimit();
    const rec = recordTrial(t, this.records.length, this.response?.key ?? null, this.response?.rt ?? null, this.response?.input);
    this.records.push(rec);
    this.state = "between";
    if (this.practice || t.feedback) {
      const result = rec.correct ? "correct" : rec.response === null && rec.expected !== null ? "timeout" : "incorrect";
      this.onView({ phase: "feedback", result, trial: t });
      this.later(700, () => this.iti(t));
    } else this.iti(t);
  }

  private iti(t: Trial) {
    if (t.itiMs > 0) {
      this.onView({ phase: "iti", trial: t });
      this.later(t.itiMs, () => this.next());
    } else this.next();
  }

  pause(reason: "user" | "hidden") {
    if (this.state === "done" || this.state === "paused" || this.state === "idle") return;
    // A trial in progress is discarded; the pure session re-presents it on resume.
    if (this.state === "cue" || this.state === "awaiting-onset" || this.state === "stimulus" || this.state === "masked") {
      this.interruptions += 1;
    }
    this.clear();
    if (this.runningSince !== null) this.activeMs += performance.now() - this.runningSince;
    this.runningSince = null;
    this.state = "paused";
    this.onView({ phase: "paused", reason });
  }

  resume() {
    if (this.state !== "paused") return;
    this.runningSince = performance.now();
    this.state = "between";
    this.onView({ phase: "ready" });
    this.later(700, () => {
      this.armTimeLimit();
      this.next();
    });
  }

  private finish() {
    if (this.state === "done") return;
    this.clear();
    this.state = "done";
    this.onFinish({
      records: this.records,
      interruptions: this.interruptions,
      inputs: this.inputs,
      startedAt: this.startedAt,
      durationMs: Math.round(this.elapsed()),
    });
  }

  stop() {
    this.clear();
    this.state = "done";
  }

}

export function TrialRunner({
  session,
  adapter,
  practice,
  onFinish,
  onQuit,
}: {
  session: TrialSession;
  adapter: TaskAdapter;
  practice: boolean;
  onFinish: (o: RunOutcome) => void;
  onQuit: () => void;
}) {
  const m = useMessages();
  const { stimulusPatterns } = usePreferences();
  const [view, setView] = useState<View>({ phase: "ready" });
  const [runner] = useState(
    () => new Runner(session, practice, setView, onFinish, (k) => (k === "rule-changed" ? m.training.run.ruleChanged : k)),
  );
  const [remaining, setRemaining] = useState<number | null>(session.timeLimitMs ? Math.round(session.timeLimitMs / 1000) : null);

  useEffect(() => {
    runner.start();
    const onVis = () => {
      if (document.visibilityState === "hidden") runner.pause("hidden");
    };
    document.addEventListener("visibilitychange", onVis);
    return () => {
      document.removeEventListener("visibilitychange", onVis);
      runner.stop();
    };
  }, [runner]);

  // Stamp onset on the frame after the stimulus is in the DOM.
  const stimulusN = view.phase === "stimulus" ? view.n : -1;
  useLayoutEffect(() => {
    if (stimulusN < 0) return;
    const id = requestAnimationFrame(() => runner.markOnset(stimulusN));
    return () => cancelAnimationFrame(id);
  }, [stimulusN, runner]);

  useEffect(() => {
    if (!session.timeLimitMs || view.phase === "paused") return;
    const id = window.setInterval(() => {
      setRemaining(Math.max(0, Math.ceil((session.timeLimitMs! - runner.elapsed()) / 1000)));
    }, 250);
    return () => window.clearInterval(id);
  }, [session.timeLimitMs, view.phase, runner]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        runner.pause("user");
        return;
      }
      const key = adapter.keys[e.key];
      if (key) {
        e.preventDefault();
        runner.respond(key, "keyboard");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [adapter, runner]);

  const done = runner.records.length;
  const progress =
    remaining !== null
      ? m.training.run.timeLeft(remaining)
      : session.total
        ? m.training.run.progress(Math.min(done + 1, session.total), session.total)
        : m.training.run.trial(done + 1);
  const isStim = view.phase === "cue" || view.phase === "stimulus" || view.phase === "masked";
  const padTrial = isStim ? view.trial : view.phase === "feedback" || view.phase === "iti" ? view.trial : null;
  const accepting = isStim && view.phase !== "cue" && !!view.live && !view.responded;

  return (
    <div className="relative flex flex-col items-center">
      <div className="mb-6 flex w-full items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-3 text-sm font-medium text-ink-muted">
          {practice ? (
            <span className="rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs">{m.training.run.practiceBadge}</span>
          ) : null}
          <span className="tnum" aria-live="off">
            {progress}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="quiet" size="sm" onClick={() => runner.pause("user")} disabled={view.phase === "paused"}>
            <Pause aria-hidden />
            {m.training.run.pause}
          </Button>
          <Button variant="quiet" size="sm" onClick={onQuit}>
            {m.training.run.quit}
          </Button>
        </div>
      </div>

      {session.total || session.timeLimitMs ? (
        <div className="-mt-4 mb-6 h-1 w-full overflow-hidden rounded-full bg-line" aria-hidden>
          <div
            className="h-full rounded-full bg-accent transition-[width] duration-300"
            style={{
              width: `${Math.min(100, session.total ? (done / session.total) * 100 : (1 - (remaining ?? 0) / Math.round((session.timeLimitMs ?? 1) / 1000)) * 100)}%`,
            }}
          />
        </div>
      ) : null}
      <div
        className={cn("relative flex w-full items-center justify-center", adapter.stageClass ?? "min-h-[260px] md:min-h-[320px]")}
        aria-live="polite"
      >
        {view.phase === "ready" ? <p className="text-lg text-ink-muted">{m.training.run.getReady}</p> : null}
        {view.phase === "announce" ? <p className="text-xl font-semibold text-accent">{view.text}</p> : null}
        {isStim ? <adapter.Stimulus trial={view.trial} phase={view.phase as StimulusPhase} patterns={stimulusPatterns} /> : null}
        {view.phase === "feedback" ? (
          <p
            className={cn(
              "flex items-center gap-2 text-xl font-semibold",
              view.result === "correct" ? "text-accent" : "text-reed",
            )}
          >
            {view.result === "correct" ? <Check className="size-6" aria-hidden /> : <X className="size-6" aria-hidden />}
            {view.result === "correct" ? m.training.run.correct : view.result === "timeout" ? m.training.run.tooSlow : m.training.run.incorrect}
          </p>
        ) : null}
        {view.phase === "iti" ? <span aria-hidden className="text-2xl text-line-strong">+</span> : null}
        {view.phase === "paused" ? (
          <div className="flex max-w-sm flex-col items-center gap-4 rounded-[var(--radius-xl)] bg-surface p-6 text-center shadow-lift" role="dialog" aria-modal="false" aria-labelledby="paused-title">
            <h2 id="paused-title" className="text-xl font-semibold">
              {m.training.run.pausedTitle}
            </h2>
            <p className="text-ink-muted">{view.reason === "hidden" ? m.training.run.hiddenBody : m.training.run.pausedBody}</p>
            <Button onClick={() => runner.resume()} autoFocus>
              {m.training.run.resume}
            </Button>
          </div>
        ) : null}
      </div>

      <div className={cn("mt-6 w-full", view.phase === "paused" && "pointer-events-none opacity-40")}>
        <adapter.Pad trial={padTrial} respond={(k, input) => runner.respond(k, input)} disabled={!accepting} patterns={stimulusPatterns} />
      </div>
      {adapter.keyHint ? (
        <p className="mt-4 hidden text-center text-xs text-ink-muted md:block">
          {m.training.run.keyHint} {adapter.keyHint}
        </p>
      ) : null}
    </div>
  );
}
