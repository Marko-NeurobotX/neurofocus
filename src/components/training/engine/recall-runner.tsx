"use client";

import { Check, Pause, Undo2, X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Shape, type ShapeKind } from "@/components/training/stimuli/shape";
import { Button } from "@/components/ui/button";
import { useMessages, usePreferences } from "@/data/hooks";
import type { InputSource, TrialRecord } from "@/domain/types";
import { inputOf } from "@/lib/result-context";
import { type RecallParams, type RecallTrial, expectedResponse, patternShowMs, recallRecord } from "@/lib/exercises/recall";
import { cn } from "@/lib/utils";
import type { RunOutcome } from "./trial-runner";

export const SEQUENCE_SYMBOLS: { kind: ShapeKind; tone: number }[] = [
  { kind: "circle", tone: 0 },
  { kind: "square", tone: 1 },
  { kind: "triangle", tone: 2 },
  { kind: "diamond", tone: 3 },
  { kind: "star", tone: 4 },
  { kind: "hexagon", tone: 5 },
  { kind: "cross", tone: 6 },
  { kind: "ring", tone: 1 },
  { kind: "square", tone: 3 },
];

type Phase = "ready" | "present" | "recall" | "feedback" | "paused";

/**
 * Presentation → recall loop for span tasks. `next(history)` must be pure,
 * so an interrupted trial is simply asked for again on resume.
 */
export function RecallRunner({
  params,
  next,
  kind,
  practice,
  onFinish,
  onQuit,
}: {
  params: RecallParams;
  next: (history: TrialRecord[]) => RecallTrial | null;
  kind: "grid" | "symbols";
  practice: boolean;
  onFinish: (o: RunOutcome) => void;
  onQuit: () => void;
}) {
  const m = useMessages();
  const { stimulusPatterns } = usePreferences();
  const [records, setRecords] = useState<TrialRecord[]>([]);
  const [trial, setTrial] = useState<RecallTrial | null>(null);
  const [phase, setPhase] = useState<Phase>("ready");
  const [step, setStep] = useState(0); // presentation step: even = item on, odd = gap
  const [response, setResponse] = useState<number[]>([]);
  const [lastCorrect, setLastCorrect] = useState(false);
  const recallStart = useRef(0);
  const interruptions = useRef(0);
  const started = useRef(0);
  const activeMs = useRef(0);
  const runningSince = useRef(0);
  const pausedRef = useRef(false);
  const inputs = useRef<Partial<Record<InputSource, number>>>({});
  const lastInput = useRef<InputSource | undefined>(undefined);
  // Latest callbacks in refs: the phase timers must not restart when the parent re-renders
  // and passes new function identities.
  const nextRef = useRef(next);
  const finishRef = useRef(onFinish);
  useLayoutEffect(() => {
    nextRef.current = next;
    finishRef.current = onFinish;
  });

  useEffect(() => {
    started.current = Date.now();
    runningSince.current = performance.now();
  }, []);

  const finish = useCallback((recs: TrialRecord[]) => {
    activeMs.current += performance.now() - runningSince.current;
    finishRef.current({
      records: recs,
      interruptions: interruptions.current,
      inputs: inputs.current,
      startedAt: started.current,
      durationMs: Math.round(activeMs.current),
    });
  }, []);

  const advance = useCallback(
    (recs: TrialRecord[]) => {
      const t = nextRef.current(recs);
      if (!t) return finish(recs);
      setTrial(t);
      setResponse([]);
      setStep(0);
      setPhase("present");
    },
    [finish],
  );

  // Phase timers.
  useEffect(() => {
    let id: number | undefined;
    if (phase === "ready") id = window.setTimeout(() => advance(records), 900);
    if (phase === "present" && trial) {
      if (trial.presentation === "simultaneous") {
        id = window.setTimeout(() => {
          recallStart.current = performance.now();
          setPhase("recall");
        }, patternShowMs(trial));
      } else {
        const total = trial.items.length * 2;
        const isGap = step % 2 === 1;
        id = window.setTimeout(
          () => {
            if (step + 1 >= total) {
              recallStart.current = performance.now();
              setPhase("recall");
            } else setStep(step + 1);
          },
          isGap ? trial.gapMs : trial.itemMs,
        );
      }
    }
    if (phase === "feedback") id = window.setTimeout(() => advance(records), lastCorrect ? 700 : 1500);
    return () => window.clearTimeout(id);
  }, [phase, step, trial, records, advance, lastCorrect]);

  const pause = useCallback(() => {
    if (pausedRef.current) return;
    pausedRef.current = true;
    if (phase === "present" || phase === "recall") interruptions.current += 1;
    activeMs.current += performance.now() - runningSince.current;
    setPhase("paused");
  }, [phase]);

  const resume = () => {
    pausedRef.current = false;
    runningSince.current = performance.now();
    setPhase("ready");
  };

  useEffect(() => {
    const onVis = () => {
      if (document.visibilityState === "hidden") pause();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, [pause]);

  const submit = (resp: number[]) => {
    if (!trial) return;
    const rec = recallRecord(trial, resp, performance.now() - recallStart.current, lastInput.current);
    const recs = [...records, rec];
    setRecords(recs);
    setLastCorrect(rec.correct);
    setPhase("feedback");
  };

  const pick = (item: number, input: InputSource) => {
    if (phase !== "recall" || !trial) return;
    if (trial.order === "any" && response.includes(item)) return;
    inputs.current[input] = (inputs.current[input] ?? 0) + 1;
    lastInput.current = input;
    const resp = [...response, item];
    setResponse(resp);
    if (resp.length === trial.items.length) submit(resp);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") pause();
      if (kind === "symbols" && phase === "recall") {
        const n = Number(e.key);
        if (n >= 1 && n <= params.pool) pick(n - 1, "keyboard");
        if (e.key === "Backspace") setResponse((r) => r.slice(0, -1));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const lit = new Set<number>();
  if (phase === "present" && trial) {
    if (trial.presentation === "simultaneous") trial.items.forEach((i) => lit.add(i));
    else if (step % 2 === 0) lit.add(trial.items[step / 2]);
  }
  const expected = trial ? expectedResponse(trial) : [];
  const status =
    phase === "present" ? m.training.run.watch : phase === "recall" ? `${m.training.run.yourTurn} · ${m.training.run.recallLeft((trial?.items.length ?? 0) - response.length)}` : "";

  return (
    <div className="flex flex-col items-center">
      <div className="mb-6 flex w-full items-center justify-between gap-4 border-b border-line pb-4">
        <div className="flex items-center gap-3 text-sm font-medium text-ink-muted">
          {practice ? <span className="rounded-full border border-dashed border-line-strong px-2.5 py-0.5 text-xs">{m.training.run.practiceBadge}</span> : null}
          <span className="tnum">
            {m.training.run.trial(records.length + (phase === "feedback" ? 0 : 1))}
            {trial ? `, ${m.training.run.length(trial.length)}` : ""}
          </span>
        </div>
        <div className="flex items-center gap-1">
          <Button variant="quiet" size="sm" onClick={pause} disabled={phase === "paused"}>
            <Pause aria-hidden />
            {m.training.run.pause}
          </Button>
          <Button variant="quiet" size="sm" onClick={onQuit}>
            {m.training.run.quit}
          </Button>
        </div>
      </div>

      <p className={cn("mb-5 flex h-7 items-center gap-2 text-lg font-medium", phase === "feedback" && (lastCorrect ? "text-accent" : "text-reed"))} aria-live="assertive">
        {phase === "ready" ? m.training.run.getReady : null}
        {phase === "feedback" ? (
          <>
            {lastCorrect ? <Check className="size-5" aria-hidden /> : <X className="size-5" aria-hidden />}
            {lastCorrect ? m.training.run.correct : m.training.run.incorrect}
          </>
        ) : (
          status
        )}
      </p>

      {phase === "paused" ? (
        <div className="flex max-w-sm flex-col items-center gap-4 rounded-[var(--radius-xl)] bg-surface p-6 text-center shadow-lift">
          <h2 className="text-xl font-semibold">{m.training.run.pausedTitle}</h2>
          <p className="text-ink-muted">{m.training.run.pausedBody}</p>
          <Button onClick={resume} autoFocus>
            {m.training.run.resume}
          </Button>
        </div>
      ) : kind === "grid" ? (
        <div
          className="grid w-full max-w-[min(440px,88vw)] gap-2"
          style={{ gridTemplateColumns: `repeat(${params.gridSize}, minmax(0, 1fr))` }}
          role="group"
          aria-label={m.training.run.yourTurn}
        >
          {Array.from({ length: params.gridSize * params.gridSize }, (_, i) => {
            const chosenAt = response.indexOf(i);
            const showAnswer = phase === "feedback" && !lastCorrect && expected.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-label={`${Math.floor(i / params.gridSize) + 1}, ${(i % params.gridSize) + 1}`}
                aria-pressed={chosenAt > -1}
                disabled={phase !== "recall"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  pick(i, inputOf(e));
                }}
                onClick={(e) => e.detail === 0 && pick(i, "keyboard")}
                className={cn(
                  "relative aspect-square rounded-[12px] border transition-colors duration-150 disabled:cursor-default",
                  lit.has(i) ? "border-[var(--cat-memory)] bg-[var(--cat-memory)]" : chosenAt > -1 ? "border-accent bg-accent" : "border-line bg-surface",
                  phase === "recall" && chosenAt === -1 && "hover:bg-surface-2",
                  showAnswer && "border-dashed border-[var(--cat-memory)]",
                )}
              >
                {showAnswer && trial?.order !== "any" ? (
                  <span className="tnum absolute inset-0 flex items-center justify-center text-sm font-semibold text-[var(--cat-memory)]">
                    {expected.indexOf(i) + 1}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      ) : (
        <div className="flex w-full flex-col items-center gap-6">
          <div className="flex h-32 items-center justify-center" aria-hidden={phase !== "present"}>
            {phase === "present" && step % 2 === 0 && trial ? (
              <Shape {...symbolProps(trial.items[step / 2])} patterns={stimulusPatterns} size={112} />
            ) : phase === "feedback" && !lastCorrect ? (
              <div className="flex flex-wrap justify-center gap-1.5">
                {expected.map((it, i) => (
                  <Shape key={i} {...symbolProps(it)} patterns={stimulusPatterns} size={34} />
                ))}
              </div>
            ) : (
              <div className="flex min-h-10 flex-wrap justify-center gap-1.5">
                {response.map((it, i) => (
                  <Shape key={i} {...symbolProps(it)} patterns={stimulusPatterns} size={34} />
                ))}
              </div>
            )}
          </div>
          <div className="grid w-full max-w-md grid-cols-3 gap-2">
            {Array.from({ length: params.pool }, (_, i) => (
              <button
                key={i}
                type="button"
                disabled={phase !== "recall"}
                onPointerDown={(e) => {
                  e.preventDefault();
                  pick(i, inputOf(e));
                }}
                onClick={(e) => e.detail === 0 && pick(i, "keyboard")}
                className="flex h-16 items-center justify-center rounded-[14px] border border-line bg-surface transition-colors hover:border-line-strong disabled:opacity-50"
                aria-label={`${i + 1}`}
              >
                <Shape {...symbolProps(i)} patterns={stimulusPatterns} size={36} />
              </button>
            ))}
          </div>
          <Button variant="quiet" size="sm" disabled={phase !== "recall" || response.length === 0} onClick={() => setResponse((r) => r.slice(0, -1))}>
            <Undo2 aria-hidden />
            {m.training.run.undo}
          </Button>
        </div>
      )}
    </div>
  );
}

function symbolProps(i: number) {
  const s = SEQUENCE_SYMBOLS[i % SEQUENCE_SYMBOLS.length];
  return { kind: s.kind, tone: s.tone };
}
