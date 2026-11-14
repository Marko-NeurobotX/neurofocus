"use client";

import { AlertTriangle, ChevronLeft, FlaskConical, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { RecallRunner } from "@/components/training/engine/recall-runner";
import { type RunOutcome, TrialRunner } from "@/components/training/engine/trial-runner";
import { CategoryMark } from "@/components/training/category-mark";
import { getAdapter } from "@/components/training/tasks";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { useActions, useAppState, useExerciseCopy, useMessages } from "@/data/hooks";
import { activeProgramRun, programActions, stepFor } from "@/data/program-actions";
import { type ExerciseOptions, TASK_VERSIONS, configKey, getExerciseMeta, optionsFromConfigKey } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseId, ExerciseResult, ParamValue } from "@/domain/types";
import { LOGIC } from "@/lib/exercises/registry";
import { newSeed } from "@/lib/exercises/rng";
import { captureContext } from "@/lib/result-context";
import { cn, newId } from "@/lib/utils";
import { formatMetric } from "./format";
import { ResultView } from "./result-view";
import { Sparkline } from "./sparkline";

type Stage = "overview" | "practice" | "practice-done" | "run" | "result";

interface Config {
  level: DifficultyLevel;
  variant?: string;
  options: ExerciseOptions;
}

export function ExerciseScreen({ id }: { id: ExerciseId }) {
  const m = useMessages();
  const copy = useExerciseCopy(id);
  const meta = getExerciseMeta(id);
  const actions = useActions();
  const { ready, data } = useAppState();
  const [stage, setStage] = useState<Stage>("overview");
  const [chosen, setChosen] = useState<Config | null>(null);
  const [seed, setSeed] = useState(0);
  const [round, setRound] = useState(0);
  const [result, setResult] = useState<ExerciseResult | null>(null);
  const [practiceScore, setPracticeScore] = useState<[number, number]>([0, 0]);
  const [saveState, setSaveState] = useState<"saving" | "saved" | "failed">("saving");

  // Next.js keeps visited pages alive in the background; never resume a half-played round.
  useLayoutEffect(() => () => setStage((s) => (s === "run" || s === "practice" ? "overview" : s)), []);

  const run = activeProgramRun(data.programRuns);
  const programStep = stepFor(run, id);
  const step = programStep > -1 && run ? run.steps[programStep] : null;

  const defaultConfig = useMemo<Config>(() => {
    const last = data.exerciseResults.find((r) => r.exerciseId === id && r.source === "user" && !r.configKey.includes("|legacy|"));
    const opts: ExerciseOptions = {};
    for (const o of meta.options ?? []) (opts as Record<string, ParamValue>)[o.id] = o.default;
    if (last) {
      return { level: last.difficulty.level, variant: last.variant ?? meta.variants?.[0], options: { ...opts, ...restoreOptions(last) } };
    }
    return { level: meta.levels.includes("intermediate") ? "intermediate" : meta.levels[0], variant: meta.variants?.[0], options: opts };
  }, [data.exerciseResults, id, meta]);

  const base = chosen ?? defaultConfig;
  const config: Config = step && step.kind === "exercise" ? { ...base, level: step.level, variant: step.variant ?? base.variant ?? meta.variants?.[0] } : base;
  const tones = meta.usesTones && data.preferences.stimulusPatterns ? "pattern" : undefined;
  const fullOptions: ExerciseOptions = { ...config.options, ...(tones ? { tones } : {}) };
  const key = configKey(id, config.level, config.variant, fullOptions);
  const logic = LOGIC[id];
  const params = useMemo(
    () => logic.params(config.level, config.variant, fullOptions) as Record<string, ParamValue>,
    // fullOptions is rebuilt each render; key captures its content.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [logic, key],
  );
  const adapter = useMemo(() => (logic.kind === "discrete" ? getAdapter(id, params) : null), [logic, id, params]);
  const history = data.exerciseResults.filter((r) => r.configKey === key).toSorted((a, b) => a.completedAt.localeCompare(b.completedAt));

  const begin = (practice: boolean) => {
    setSeed(newSeed());
    setRound((r) => r + 1);
    setStage(practice ? "practice" : "run");
  };

  const finish = (o: RunOutcome) => {
      if (stage === "practice") {
        setPracticeScore([o.records.filter((r) => r.correct).length, o.records.length]);
        setStage("practice-done");
        return;
      }
      const scored = logic.score(o.records, params as never);
      const r: ExerciseResult = {
        id: newId(),
        schemaVersion: 3,
        taskVersion: TASK_VERSIONS[id],
        source: "user",
        exerciseId: id,
        sessionId: run && programStep > -1 ? run.id : newId(),
        ...(config.variant ? { variant: config.variant } : {}),
        difficulty: { level: config.level, params, options: optionsRecord(fullOptions) },
        configKey: key,
        seed,
        startedAt: new Date(o.startedAt).toISOString(),
        completedAt: new Date().toISOString(),
        durationMs: o.durationMs,
        interruptions: o.interruptions,
        trials: o.records,
        ...scored,
        context: captureContext(o.inputs),
      };
      setResult(r);
      setStage("result");
      void persist(r);
  };

  /** Saves a result; the result screen shows the outcome and offers a retry. */
  const persist = async (r: ExerciseResult) => {
    setSaveState("saving");
    const saved = await actions.addExerciseResult(r);
    if (!saved.ok) {
      setSaveState("failed");
      return;
    }
    if (run && programStep > -1) await programActions.completeStep(run, programStep, r.id);
    setSaveState("saved");
  };

  const quit = useCallback(() => setStage("overview"), []);

  if (!ready) {
    return (
      <div className="flex flex-col gap-6" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-72 w-full" />
      </div>
    );
  }

  const back = (
    <Link href="/training" className="-ml-2 inline-flex h-9 w-fit items-center gap-1 rounded-full px-2 text-sm font-medium text-ink-muted hover:text-ink">
      <ChevronLeft className="size-4" aria-hidden />
      {m.training.toLibrary}
    </Link>
  );

  if (stage === "practice" || stage === "run") {
    const practice = stage === "practice";
    return (
      <div className="flex flex-col gap-4" key={round}>
        <h1 className="sr-only">{copy.title}</h1>
        {logic.kind === "discrete" && adapter ? (
          <TrialRunner
            session={practice ? logic.practice(params, seed) : logic.session(params, seed)}
            adapter={adapter}
            practice={practice}
            onFinish={finish}
            onQuit={quit}
          />
        ) : logic.kind === "recall" ? (
          <RecallRunner
            params={params as never}
            kind={id === "memory-grid" ? "grid" : "symbols"}
            practice={practice}
            next={practice ? (h) => logic.practice(params as never, seed)[h.length] ?? null : (h) => logic.next(h, params as never, seed)}
            onFinish={finish}
            onQuit={quit}
          />
        ) : null}
      </div>
    );
  }

  if (stage === "result" && result) {
    return (
      <div className="flex flex-col gap-8">
        {back}
        <ResultView
          result={result}
          previous={history.filter((r) => r.id !== result.id)}
          onAgain={() => begin(false)}
          onSettings={() => setStage("overview")}
          saveState={saveState}
          onRetrySave={() => void persist(result)}
          programRun={run ? data.programRuns.find((r) => r.id === run.id) ?? null : null}
        />
      </div>
    );
  }

  const levelOptions = meta.levels;
  const primary = history.at(-1)?.primaryMetric;

  return (
    <div className="flex flex-col gap-8">
      {back}
      {step ? (
        <p className="rounded-[12px] border border-dashed border-line-strong px-4 py-2.5 text-sm text-ink-muted">
          {m.training.overview.programStep(programStep + 1, run!.steps.length, m.training.programs.items[run!.programId].title)}
        </p>
      ) : null}

      {stage === "practice-done" ? (
        <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-accent-soft/60 p-5" role="status">
          <h2 className="font-semibold">{m.training.run.practiceDone}</h2>
          <p className="text-ink-muted">{m.training.run.practiceDoneBody(practiceScore[0], practiceScore[1])}</p>
          <div className="flex flex-wrap gap-2">
            <Button onClick={() => begin(false)}>
              <Play aria-hidden />
              {m.training.overview.start}
            </Button>
            <Button variant="ghost" onClick={() => begin(true)}>
              {m.training.run.practiceAgain}
            </Button>
          </div>
        </div>
      ) : null}

      <div className="grid gap-10 lg:grid-cols-[1fr_400px] lg:gap-14">
        <div className="flex max-w-xl flex-col gap-8">
          <div className="flex flex-col gap-3">
            <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-ink-muted">
              <span className="inline-flex items-center gap-1.5">
                <CategoryMark category={meta.category} />
                {m.training.categories[meta.category].title}
              </span>
              <span className="inline-flex items-center gap-1.5" title={m.training.evidenceHelp[meta.evidence]}>
                <FlaskConical className="size-3.5" aria-hidden />
                {m.training.evidence[meta.evidence]}
              </span>
            </p>
            <h1 className="text-[1.75rem] font-semibold md:text-[2.25rem]">{copy.title}</h1>
            <p className="text-[1.0625rem] leading-relaxed text-ink-muted">{copy.purpose}</p>
          </div>

          <section aria-labelledby="involves" className="flex flex-col gap-1.5">
            <h2 id="involves" className="text-sm font-semibold">
              {m.training.overview.involves}
            </h2>
            <p className="text-ink-muted">{copy.constructs}</p>
          </section>

          <section aria-labelledby="howto" className="flex flex-col gap-4">
            <h2 id="howto" className="font-semibold">
              {m.training.overview.howTo}
            </h2>
            <ol className="flex flex-col gap-3">
              {copy.steps.map((s, i) => (
                <li key={s} className="flex gap-4 leading-relaxed">
                  <span className="tnum flex size-7 shrink-0 items-center justify-center rounded-full bg-surface-2 text-sm font-medium">{i + 1}</span>
                  <span className="pt-0.5">{s}</span>
                </li>
              ))}
            </ol>
          </section>

          {copy.note ? (
            <p className="flex gap-2.5 rounded-[12px] border border-dashed border-line-strong px-4 py-3 text-sm text-ink-muted">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
              {copy.note}
            </p>
          ) : null}

          <section aria-labelledby="hist" className="flex flex-col gap-3 border-t border-line pt-6">
            <h2 id="hist" className="font-semibold">
              {m.training.overview.history}
            </h2>
            {history.length === 0 || !primary ? (
              <p className="text-sm text-ink-muted">{m.training.overview.historyEmpty}</p>
            ) : (
              <div className="flex flex-wrap items-center gap-6">
                <div className="flex flex-col gap-0.5">
                  <span className="tnum text-2xl font-semibold">{formatMetric(m, copy.metrics[primary], history.at(-1)!.metrics[primary])}</span>
                  <span className="text-sm text-ink-muted">
                    {copy.metrics[primary]?.label}, {m.insights.exerciseAttempts(history.length)}
                  </span>
                </div>
                <Sparkline values={history.slice(-10).map((r) => r.metrics[primary] ?? 0)} label={copy.metrics[primary]?.label ?? ""} />
              </div>
            )}
          </section>

          <section aria-labelledby="sci" className="flex flex-col gap-2 border-t border-line pt-6">
            <h2 id="sci" className="font-semibold">
              {m.training.overview.science}
            </h2>
            <p className="text-sm leading-relaxed text-ink-muted">{copy.science.paradigm}</p>
            <p className="text-sm leading-relaxed text-ink-muted">{copy.science.cannotTell}</p>
            <Link href={`/science#${id}`} className="w-fit text-sm font-medium text-accent underline-offset-4 hover:underline">
              {m.training.scienceLink}
            </Link>
          </section>
        </div>

        <aside aria-label={m.training.overview.difficulty} className="flex flex-col gap-6 self-start rounded-[var(--radius-xl)] bg-surface p-5 shadow-lift md:p-6 lg:sticky lg:top-8">
          {meta.variants ? (
            <div className="flex flex-col gap-2">
              <Segmented
                label={m.training.overview.variant}
                value={config.variant ?? meta.variants[0]}
                onChange={(v) => setChosen({ ...config, variant: v })}
                options={meta.variants.map((v) => ({ value: v, label: copy.variants?.[v]?.label ?? v }))}
              />
              <p className="text-sm text-ink-muted">{copy.variants?.[config.variant ?? meta.variants[0]]?.body}</p>
            </div>
          ) : null}

          <fieldset className="flex flex-col gap-2" disabled={!!step}>
            <legend className="mb-2 text-sm font-medium">{m.training.overview.difficulty}</legend>
            {levelOptions.map((lv) => {
              const on = lv === config.level;
              return (
                <label
                  key={lv}
                  className={cn(
                    "flex cursor-pointer gap-3 rounded-[12px] border px-3.5 py-3 transition-colors duration-[var(--dur)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                    on ? "border-accent bg-accent-soft/50" : "border-line hover:border-line-strong",
                    step && !on && "opacity-50",
                  )}
                >
                  <input type="radio" name="level" className="mt-1 accent-[var(--accent)]" checked={on} onChange={() => setChosen({ ...config, level: lv })} />
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium">{m.training.levels[lv]}</span>
                    <span className="text-sm text-ink-muted">{copy.levels[lv]}</span>
                  </span>
                </label>
              );
            })}
            {step ? <p className="text-xs text-ink-muted">{m.training.overview.programLocked}</p> : null}
            {config.level === "adaptive" && copy.adaptiveRule ? (
              <p className="mt-1 text-sm text-ink-muted">
                <span className="font-medium text-ink">{m.training.overview.adaptiveRule}: </span>
                {copy.adaptiveRule}
              </p>
            ) : null}
            {copy.noAdaptiveReason ? <p className="mt-1 text-sm text-ink-muted">{copy.noAdaptiveReason}</p> : null}
          </fieldset>

          {meta.options?.length ? (
            <div className="flex flex-col gap-4">
              {meta.options.map((o) =>
                o.kind === "toggle" ? (
                  <Switch
                    key={o.id}
                    label={(copy.options as Record<string, { label: string; body: string }> | undefined)?.[o.id]?.label ?? o.id}
                    description={(copy.options as Record<string, { label: string; body: string }> | undefined)?.[o.id]?.body}
                    checked={!!(config.options as Record<string, ParamValue>)[o.id]}
                    onChange={(v) => setChosen({ ...config, options: { ...config.options, [o.id]: v } })}
                  />
                ) : (
                  <Segmented
                    key={o.id}
                    size="sm"
                    label={copy.options?.speed?.label ?? o.id}
                    value={String((config.options as Record<string, ParamValue>)[o.id] ?? o.default)}
                    onChange={(v) => setChosen({ ...config, options: { ...config.options, [o.id]: v } })}
                    options={(o.choices ?? []).map((c) => ({ value: c, label: copy.options?.speed?.choices[c] ?? c }))}
                  />
                ),
              )}
            </div>
          ) : null}

          {tones ? <p className="text-xs text-ink-muted">{m.training.overview.patternsOn}</p> : null}

          <div className="flex flex-col gap-2 border-t border-line pt-5">
            <Button size="lg" onClick={() => begin(false)}>
              <Play aria-hidden />
              {m.training.overview.start}
            </Button>
            <Button variant="secondary" onClick={() => begin(true)}>
              {m.training.overview.practice}
            </Button>
            <p className="text-xs text-ink-muted">{m.training.overview.practiceHelp}</p>
          </div>
        </aside>
      </div>
    </div>
  );
}

/** User-chosen options of an earlier result. The tones option follows the current preference, not history. */
export function restoreOptions(r: Pick<ExerciseResult, "difficulty" | "configKey">): ExerciseOptions {
  const stored = r.difficulty.options ?? optionsFromConfigKey(r.configKey);
  const out: ExerciseOptions = {};
  if (typeof stored.timed === "boolean") out.timed = stored.timed;
  if (typeof stored.shapeOnly === "boolean") out.shapeOnly = stored.shapeOnly;
  if (typeof stored.speed === "string") out.speed = stored.speed;
  return out;
}

function optionsRecord(o: ExerciseOptions): Record<string, ParamValue> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, ParamValue>;
}
