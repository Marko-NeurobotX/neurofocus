"use client";

import { AlertTriangle, ChevronLeft, FlaskConical, Play } from "lucide-react";
import Link from "next/link";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import { RecallRunner } from "@/components/training/engine/recall-runner";
import { type RunOutcome, TrialRunner } from "@/components/training/engine/trial-runner";
import { CATEGORY_CLASSES, CategoryChip, CategoryEmblem } from "@/components/training/category";
import { getAdapter } from "@/components/training/tasks";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { Switch } from "@/components/ui/switch";
import { Tabs } from "@/components/ui/tabs";
import { useActions, useAppState, useExerciseCopy, useMessages } from "@/data/hooks";
import { activeProgramRun, programActions, stepFor } from "@/data/program-actions";
import { type ExerciseOptions, TASK_VERSIONS, configKey, getExerciseMeta, restoreOptions } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseId, ExerciseResult, ParamValue, ResultValidation } from "@/domain/types";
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
  const [saveState, setSaveState] = useState<"saving" | "saved" | "queued" | "failed">("saving");
  const [verification, setVerification] = useState<ResultValidation | undefined>(undefined);
  const [tab, setTab] = useState<"howto" | "history" | "science">("howto");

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
    setVerification(undefined);
    const saved = await actions.addExerciseResult(r);
    if (!saved.ok) {
      setSaveState("failed");
      return;
    }
    if (run && programStep > -1) await programActions.completeStep(run, programStep, r.id);
    setVerification(saved.validation);
    setSaveState(saved.status === "queued" ? "queued" : "saved");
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
          verification={verification ?? data.exerciseResults.find((x) => x.id === result.id)?.validation}
          onRetrySave={() => void persist(result)}
          programRun={run ? data.programRuns.find((r) => r.id === run.id) ?? null : null}
        />
      </div>
    );
  }

  const levelOptions = meta.levels;
  const primary = history.at(-1)?.primaryMetric;
  const k = CATEGORY_CLASSES[meta.category];
  const options = copy.options as Record<string, { label: string; body: string }> | undefined;

  const settings = (
    <div className="flex flex-col gap-5">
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
        <legend className="mb-2 text-sm font-semibold">{m.training.overview.difficulty}</legend>
        <div className={cn("grid gap-2", levelOptions.length > 3 ? "grid-cols-2" : "grid-cols-3")}>
          {levelOptions.map((lv) => {
            const on = lv === config.level;
            return (
              <label
                key={lv}
                className={cn(
                  "flex min-h-12 cursor-pointer items-center gap-2.5 rounded-[var(--radius-md)] border-2 px-3 py-2 text-[0.9375rem] font-semibold transition-colors duration-[var(--dur)] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-accent",
                  on ? "border-accent bg-accent-soft" : "border-line bg-surface hover:border-line-strong",
                  step && !on && "opacity-50",
                )}
              >
                <input type="radio" name="level" className="size-4 shrink-0 accent-[var(--accent)]" checked={on} onChange={() => setChosen({ ...config, level: lv })} />
                {m.training.levels[lv]}
              </label>
            );
          })}
        </div>
        <p className="mt-1 text-sm text-ink-muted" aria-live="polite">
          {copy.levels[config.level]}
        </p>
        {step ? <p className="text-xs text-ink-muted">{m.training.overview.programLocked}</p> : null}
        {config.level === "adaptive" && copy.adaptiveRule ? (
          <p className="text-sm text-ink-muted">
            <span className="font-semibold text-ink">{m.training.overview.adaptiveRule}: </span>
            {copy.adaptiveRule}
          </p>
        ) : null}
        {copy.noAdaptiveReason ? <p className="text-sm text-ink-muted">{copy.noAdaptiveReason}</p> : null}
      </fieldset>

      {meta.options?.length ? (
        <div className="flex flex-col gap-4">
          {meta.options.map((o) =>
            o.kind === "toggle" ? (
              <Switch
                key={o.id}
                label={options?.[o.id]?.label ?? o.id}
                description={options?.[o.id]?.body}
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
    </div>
  );

  return (
    <div className="flex flex-col gap-6 pb-20 lg:pb-0">
      {back}
      {step ? (
        <p className="rounded-[var(--radius-md)] border border-dashed border-line-strong bg-surface px-4 py-2.5 text-sm text-ink-muted">
          {m.training.overview.programStep(programStep + 1, run!.steps.length, m.training.programs.items[run!.programId].title)}
        </p>
      ) : null}

      {stage === "practice-done" ? (
        <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] bg-accent-soft p-5" role="status">
          <h2 className="font-sans font-bold">{m.training.run.practiceDone}</h2>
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

      <header className={cn("relative flex items-start justify-between gap-4 overflow-hidden rounded-[var(--radius-xl)] p-5 md:p-7", k.soft)}>
        <span aria-hidden className="lab-grid absolute inset-0 opacity-50" />
        <div className="relative flex flex-col gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <CategoryChip category={meta.category} label={m.training.categories[meta.category].title} className="bg-surface/80" />
            <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-surface/80 px-2.5 text-xs font-semibold text-ink-muted" title={m.training.evidenceHelp[meta.evidence]}>
              <FlaskConical className="size-3.5" aria-hidden />
              {m.training.evidence[meta.evidence]}
            </span>
          </div>
          <h1 className="text-[1.9rem] font-extrabold leading-tight md:text-[2.5rem]">{copy.title}</h1>
          <p className="max-w-[60ch] text-[1.0625rem] leading-relaxed text-ink-muted">{copy.purpose}</p>
        </div>
        <CategoryEmblem category={meta.category} className="relative hidden size-20 md:block" />
      </header>

      <div className="grid gap-8 lg:grid-cols-[1fr_380px] lg:gap-12">
        {/* Settings first in reading order on small screens: start is one scroll away at most. */}
        <aside aria-label={m.training.overview.difficulty} className="self-start rounded-[var(--radius-xl)] border border-line bg-surface p-5 shadow-lift md:p-6 lg:sticky lg:top-8 lg:order-2">
          {settings}
        </aside>

        <div className="flex min-w-0 flex-col gap-6 lg:order-1">
          <p className="text-sm text-ink-muted">
            <span className="font-semibold text-ink">{m.training.overview.involves}: </span>
            {copy.constructs}
          </p>
          <Tabs
            label={copy.title}
            value={tab}
            onChange={setTab}
            tabs={[
              { value: "howto", label: m.training.tabs.howTo },
              { value: "history", label: m.training.tabs.history },
              { value: "science", label: m.training.tabs.science },
            ]}
          >
            {tab === "howto" ? (
              <div className="flex flex-col gap-5">
                <ol className="flex flex-col gap-3">
                  {copy.steps.map((s, i) => (
                    <li key={s} className="flex gap-4 leading-relaxed">
                      <span className={cn("tnum flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold", k.soft, k.ink)}>{i + 1}</span>
                      <span className="pt-0.5">{s}</span>
                    </li>
                  ))}
                </ol>
                {copy.note ? (
                  <p className="flex gap-2.5 rounded-[var(--radius-md)] border border-dashed border-line-strong px-4 py-3 text-sm text-ink-muted">
                    <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {copy.note}
                  </p>
                ) : null}
              </div>
            ) : null}
            {tab === "history" ? (
              <div className="flex flex-col gap-3">
                <p className="text-sm text-ink-muted">{m.training.overview.history}</p>
                {history.length === 0 || !primary ? (
                  <p className="text-ink-muted">{m.training.overview.historyEmpty}</p>
                ) : (
                  <div className="flex flex-wrap items-center gap-6">
                    <div className="flex flex-col gap-0.5">
                      <span className="tnum font-display text-3xl font-bold">{formatMetric(m, copy.metrics[primary], history.at(-1)!.metrics[primary])}</span>
                      <span className="text-sm text-ink-muted">
                        {copy.metrics[primary]?.label}, {m.insights.exerciseAttempts(history.length)}
                      </span>
                    </div>
                    <Sparkline values={history.slice(-10).map((r) => r.metrics[primary] ?? 0)} label={copy.metrics[primary]?.label ?? ""} />
                  </div>
                )}
              </div>
            ) : null}
            {tab === "science" ? (
              <div className="flex flex-col gap-3">
                <p className="leading-relaxed text-ink-muted">{copy.science.paradigm}</p>
                <p className="leading-relaxed text-ink-muted">{copy.science.cannotTell}</p>
                <Link href={`/science#${id}`} className="w-fit text-sm font-semibold text-accent-hover underline-offset-4 hover:underline dark:text-accent">
                  {m.training.scienceLink}
                </Link>
              </div>
            ) : null}
          </Tabs>
        </div>
      </div>

      {/* Always-reachable start on phones and tablets. */}
      <div className="fixed inset-x-0 bottom-16 z-20 border-t border-line bg-surface/95 px-4 py-3 backdrop-blur pb-safe lg:hidden">
        <div className="mx-auto flex max-w-xl items-center gap-3">
          <span className="min-w-0 flex-1 truncate text-sm">
            <span className="font-semibold">{copy.title}</span>
            <span className="text-ink-muted">, {m.training.levels[config.level].toLowerCase()}</span>
          </span>
          <Button onClick={() => begin(false)} aria-label={`${m.training.overview.start}: ${copy.title}`}>
            <Play aria-hidden />
            {m.training.overview.start}
          </Button>
        </div>
      </div>
    </div>
  );
}

function optionsRecord(o: ExerciseOptions): Record<string, ParamValue> {
  return Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) as Record<string, ParamValue>;
}
