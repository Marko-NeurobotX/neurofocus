"use client";

import { ArrowDownRight, ArrowRight, ArrowUpRight, Minus, Play, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AttentionLine } from "@/components/attention/attention-line";
import { FocusBars } from "@/components/charts/lazy";
import { CATEGORY_CLASSES, CategoryChip, CategoryEmblem } from "@/components/training/category";
import { compare, formatMetric } from "@/components/training/journey/format";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { useActiveFocus, useAppState, useAuth, useExerciseCopyLookup, useIntlLocale, useMessages } from "@/data/hooks";
import { inAccount } from "@/data/auth";
import { ResultVerification } from "@/components/training/verification-badge";
import { AccountOverview } from "./account-overview";
import { focusActions } from "@/data/focus-actions";
import { activeProgramRun, completedToday, nextStepIndex } from "@/data/program-actions";
import { FOCUS_PRESETS } from "@/domain/catalog";
import { exerciseHref, getExerciseMeta } from "@/domain/exercises";
import type { ExerciseResult, ProgramStep } from "@/domain/types";
import { dayKey, partOfDay, startOfWeek } from "@/lib/dates";
import { recommendExercise } from "@/lib/recommend";
import { focusMinutesByDay, sessionsOn, totalFocusMinutes, weekDays } from "@/lib/stats";
import { cn } from "@/lib/utils";

const stepHref = (s: ProgramStep) => (s.kind === "focus" ? "/focus" : exerciseHref(s.exerciseId));

/**
 * Home. Order follows what people come to do: an exercise, a programme, a
 * focus session, then progress. Every number here is the user's own data;
 * demo examples live only on the Insights page.
 */
export function DashboardScreen() {
  const m = useMessages();
  const d = m.dashboard;
  const locale = useIntlLocale();
  const router = useRouter();
  const copyOf = useExerciseCopyLookup();
  const { ready, data } = useAppState();
  const active = useActiveFocus();
  const [goal, setGoal] = useState("");
  const [minutes, setMinutes] = useState<string | null>(null);
  const chosen = minutes ?? String(data.preferences.defaultFocusMinutes);

  if (!ready) {
    return (
      <div className="flex flex-col gap-8" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  const now = new Date();
  // User records only — never merged with demo data.
  const { sessions, exerciseResults, distractions, programRuns } = data;
  const todaySessions = sessionsOn(sessions, now);
  const todayExercises = exerciseResults.filter((r) => dayKey(r.completedAt) === dayKey(now));
  const weekStart = startOfWeek(now).toISOString();
  const weekSessions = sessions.filter((s) => s.startedAt >= weekStart);
  const weekExercises = exerciseResults.filter((r) => r.completedAt >= weekStart);
  const weekResisted = distractions.filter((x) => x.kind === "urge" && x.outcome === "resisted" && x.at >= weekStart).length;
  const hasData = sessions.length + exerciseResults.length + distractions.length > 0;

  const rec = recommendExercise(exerciseResults, now);
  const recMeta = getExerciseMeta(rec.exerciseId);
  const recCopy = copyOf(rec.exerciseId);
  const recClasses = CATEGORY_CLASSES[recMeta.category];
  const recReason =
    rec.reason === "untried" ? d.exercise.untried : rec.reason === "never-category" ? d.exercise.neverCategory : d.exercise.stale(rec.days);

  const run = activeProgramRun(programRuns);
  const runNext = run ? nextStepIndex(run) : -1;
  const dailyDone = completedToday(programRuns, "daily-focus");

  const durationOptions = [...new Set([...FOCUS_PRESETS, data.preferences.defaultFocusMinutes])]
    .sort((a, b) => a - b)
    .map((p) => ({ value: String(p), label: m.common.minutes(p) }));

  const startFocus = (e: FormEvent) => {
    e.preventDefault();
    focusActions.start(goal, Number(chosen));
    router.push("/focus");
  };

  const offsetsBySession = new Map<string, number[]>();
  for (const x of distractions) {
    if (x.sessionId && x.offsetSeconds !== undefined) offsetsBySession.set(x.sessionId, [...(offsetsBySession.get(x.sessionId) ?? []), x.offsetSeconds]);
  }

  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-col gap-2">
        <p className="text-sm font-medium text-ink-muted">{now.toLocaleDateString(locale, { weekday: "long", day: "numeric", month: "long" })}</p>
        <h1 className="text-[2rem] font-extrabold leading-tight md:text-[2.6rem]">{d.greeting(partOfDay(now), data.profile.name)}</h1>
        <p className="text-[1.0625rem] text-ink-muted">
          {todaySessions.length || todayExercises.length ? d.leadSome(totalFocusMinutes(todaySessions), todayExercises.length) : d.leadEmpty}
        </p>
      </header>

      {/* 1–3: the three things people come here to do. */}
      <section className="grid gap-4 lg:grid-cols-[1.35fr_1fr]" aria-label={d.exercise.label}>
        <article className={cn("relative flex min-h-[300px] flex-col justify-between gap-6 overflow-hidden rounded-[var(--radius-xl)] p-6 md:p-8 lg:row-span-2", recClasses.soft)}>
          <span aria-hidden className="lab-grid absolute inset-0 opacity-50" />
          <div className="relative flex items-start justify-between gap-4">
            <div className="flex flex-col gap-3">
              <span className="text-sm font-semibold text-ink-muted">{d.exercise.label}</span>
              <CategoryChip category={recMeta.category} label={m.training.categories[recMeta.category].title} className="w-fit bg-surface/80" />
            </div>
            <CategoryEmblem category={recMeta.category} className="size-16 md:size-20" />
          </div>
          <div className="relative flex flex-col gap-2">
            <p className={cn("text-sm font-semibold", recClasses.ink)}>{recReason}</p>
            <h2 className="text-[1.9rem] font-extrabold leading-tight md:text-[2.4rem]">{recCopy.title}</h2>
            <p className="max-w-[44ch] text-ink-muted">{recCopy.summary}</p>
          </div>
          <div className="relative flex flex-wrap items-center gap-3">
            <ButtonLink href={exerciseHref(rec.exerciseId)} size="lg">
              <Play aria-hidden />
              {d.exercise.start}
            </ButtonLink>
            <span className="text-sm text-ink-muted">{m.training.minutes(recMeta.minutes)}</span>
            <Link href="/training" className="ml-auto text-sm font-semibold text-ink underline-offset-4 hover:underline">
              {d.exercise.all}
            </Link>
          </div>
        </article>

        <article className="flex flex-col justify-between gap-4 rounded-[var(--radius-xl)] border border-line bg-surface p-6">
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold text-ink-muted">{d.program.label}</span>
            {run && runNext > -1 ? (
              <>
                <h2 className="text-xl font-bold">{d.program.continueTitle(m.training.programs.items[run.programId].title)}</h2>
                <p className="text-sm text-ink-muted">{d.program.step(runNext + 1, run.steps.length)}</p>
                <ol className="mt-2 flex gap-1.5" aria-hidden>
                  {run.steps.map((_, i) => (
                    <span key={i} className={cn("h-1.5 flex-1 rounded-full", run.completed[i] ? "bg-accent" : i === runNext ? "bg-accent/40" : "bg-line")} />
                  ))}
                </ol>
              </>
            ) : dailyDone ? (
              <p className="text-ink-muted">{d.program.doneToday}</p>
            ) : (
              <>
                <h2 className="text-xl font-bold">{d.program.suggestTitle}</h2>
                <p className="text-sm text-ink-muted">{d.program.suggestBody}</p>
              </>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {run && runNext > -1 ? (
              <ButtonLink href={stepHref(run.steps[runNext])} variant="secondary">
                {d.program.continue}
                <ArrowRight aria-hidden />
              </ButtonLink>
            ) : !dailyDone ? (
              <ButtonLink href="/training/programs/daily-focus" variant="secondary">
                {d.program.view}
                <ArrowRight aria-hidden />
              </ButtonLink>
            ) : null}
            <ButtonLink href="/training#programs" variant="ghost">
              {d.program.browse}
            </ButtonLink>
          </div>
        </article>

        <article className="flex flex-col gap-4 rounded-[var(--radius-xl)] border border-line bg-surface p-6">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <span className="text-sm font-semibold text-ink-muted">{d.focus.label}</span>
              <h2 className="text-xl font-bold">{active ? active.goal || m.focus.noGoal : d.focus.body}</h2>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-soft text-accent-hover dark:text-accent">
              <Timer className="size-5" aria-hidden />
            </span>
          </div>
          {active ? (
            <ButtonLink href="/focus" className="w-fit">
              <Play aria-hidden />
              {d.continueSession}
            </ButtonLink>
          ) : (
            <form onSubmit={startFocus} className="flex flex-col gap-3">
              <label htmlFor="quick-goal" className="sr-only">
                {d.goalLabel}
              </label>
              <Input id="quick-goal" value={goal} maxLength={120} autoComplete="off" onChange={(e) => setGoal(e.target.value)} placeholder={d.goalPlaceholder} />
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Segmented label={m.focus.durationLabel} hideLabel size="sm" value={chosen} onChange={setMinutes} options={durationOptions} />
                <Button type="submit">
                  <Play aria-hidden />
                  {d.start}
                </Button>
              </div>
            </form>
          )}
        </article>
      </section>

      {/* 4: progress — the user's own records only. */}
      <section aria-labelledby="progress" className="flex flex-col gap-6">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 id="progress" className="text-[1.5rem] font-bold">
              {d.progressTitle}
            </h2>
            <p className="text-sm text-ink-muted">{d.progressLead}</p>
          </div>
          <Link href="/insights" className="text-sm font-semibold text-accent-hover underline-offset-4 hover:underline dark:text-accent">
            {d.seeAll}
          </Link>
        </div>

        {!hasData ? (
          <div className="flex flex-col gap-3 rounded-[var(--radius-xl)] border border-dashed border-line-strong bg-surface p-6 md:p-8">
            <h3 className="text-lg font-bold">{d.emptyTitle}</h3>
            <p className="max-w-[62ch] text-ink-muted">{d.emptyBody}</p>
            {data.preferences.showDemoData ? (
              <Link href="/insights" className="w-fit text-sm font-semibold text-accent-hover underline underline-offset-4 dark:text-accent">
                {d.emptyDemo}
              </Link>
            ) : null}
          </div>
        ) : (
          <>
            <AccountOverview />
            <div className="grid gap-6 rounded-[var(--radius-xl)] border border-line bg-surface p-6 md:grid-cols-[minmax(0,240px)_1fr] md:p-8">
              <div className="flex flex-col gap-5">
                <h3 className="font-bold">{d.weekTitle}</h3>
                <dl className="grid grid-cols-3 gap-4 md:grid-cols-1">
                  {[
                    [totalFocusMinutes(weekSessions), d.weekFocus],
                    [weekExercises.length, d.weekExercises],
                    [weekResisted, d.weekUrges],
                  ].map(([value, label]) => (
                    <div key={String(label)} className="flex flex-col gap-0.5">
                      <dd className="tnum font-display text-[1.9rem] font-bold leading-none">{value}</dd>
                      <dt className="text-sm text-ink-muted">{label}</dt>
                    </div>
                  ))}
                </dl>
              </div>
              {weekSessions.length ? (
                <FocusBars data={focusMinutesByDay(sessions, weekDays(now))} label={d.weekChartLabel} formatTick={(x) => m.dates.weekdaysShort[x.getDay()]} height={200} />
              ) : (
                <p className="self-center text-sm text-ink-muted">{d.weekNoFocus}</p>
              )}
            </div>

            {todaySessions.length ? (
              <div className="flex flex-col gap-4">
                <h3 className="font-bold">{d.todayTitle}</h3>
                <ul className="flex flex-col gap-4">
                  {todaySessions.map((s) => {
                    const offsets = offsetsBySession.get(s.id) ?? [];
                    return (
                      <li key={s.id} className="flex flex-col gap-2">
                        <div className="flex items-baseline justify-between gap-4 text-sm">
                          <span className="truncate font-medium">{s.goal || m.focus.noGoal}</span>
                          <span className="tnum shrink-0 text-ink-muted">{m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes)}</span>
                        </div>
                        <AttentionLine
                          plannedSeconds={s.plannedMinutes * 60}
                          focusedSeconds={s.focusedSeconds}
                          offsets={offsets}
                          label={`${m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes)}, ${m.common.distractions(offsets.length)}`}
                        />
                      </li>
                    );
                  })}
                </ul>
              </div>
            ) : null}

            <div className="grid gap-8 lg:grid-cols-2">
              <div className="flex flex-col gap-3">
                <h3 className="font-bold">{d.recentExercises}</h3>
                {exerciseResults.length === 0 ? (
                  <p className="text-sm text-ink-muted">{d.recentExercisesEmpty}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
                    {exerciseResults.slice(0, 4).map((r) => (
                      <RecentResult key={r.id} result={r} history={exerciseResults} />
                    ))}
                  </ul>
                )}
              </div>
              <div className="flex flex-col gap-3">
                <h3 className="font-bold">{d.recentFocus}</h3>
                {sessions.length === 0 ? (
                  <p className="text-sm text-ink-muted">{d.recentFocusEmpty}</p>
                ) : (
                  <ul className="flex flex-col divide-y divide-line rounded-[var(--radius-lg)] border border-line bg-surface">
                    {sessions.slice(0, 4).map((s) => {
                      const offsets = offsetsBySession.get(s.id) ?? [];
                      return (
                        <li key={s.id} className="flex flex-col gap-2 px-4 py-3.5">
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate font-medium">{s.goal || m.focus.noGoal}</span>
                            <span className="tnum shrink-0 text-ink-muted">
                              {new Date(s.startedAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
                            </span>
                          </div>
                          <AttentionLine plannedSeconds={s.plannedMinutes * 60} focusedSeconds={s.focusedSeconds} offsets={offsets} label={m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes)} />
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** One result with its change against earlier results on the same configuration. */
function RecentResult({ result: r, history }: { result: ExerciseResult; history: ExerciseResult[] }) {
  const m = useMessages();
  const signedIn = inAccount(useAuth().status);
  const locale = useIntlLocale();
  const copy = useExerciseCopyLookup()(r.exerciseId);
  const meta = getExerciseMeta(r.exerciseId);
  const mc = copy.metrics[r.primaryMetric];
  const previous = history.filter((x) => x.configKey === r.configKey && x.completedAt < r.completedAt).map((x) => x.metrics[r.primaryMetric]).filter((v) => v !== undefined);
  const cmp = compare(r.metrics[r.primaryMetric] ?? 0, previous, mc?.better);
  const v = m.dashboard.vsPrevious;
  const Icon = !cmp ? null : cmp.verdict === "better" ? ArrowUpRight : cmp.verdict === "worse" ? ArrowDownRight : Minus;
  return (
    <li>
      <Link href={exerciseHref(r.exerciseId)} className="flex items-center gap-3 px-4 py-3.5 hover:bg-surface-2/60">
        <CategoryEmblem category={meta.category} className="size-8" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{copy.title}</span>
          <span className="text-xs text-ink-muted">
            {m.training.levels[r.difficulty.level]}, {new Date(r.completedAt).toLocaleDateString(locale, { day: "numeric", month: "short" })}
          </span>
          {signedIn ? <ResultVerification id={r.id} validation={r.validation} signedIn className="mt-1 w-fit" /> : null}
        </span>
        <span className="flex flex-col items-end">
          <span className="tnum font-semibold">{formatMetric(m, mc, r.metrics[r.primaryMetric])}</span>
          <span className={cn("flex items-center gap-0.5 text-xs", cmp?.verdict === "better" ? "text-success" : cmp?.verdict === "worse" ? "text-danger" : "text-ink-muted")}>
            {Icon ? <Icon className="size-3.5" aria-hidden /> : null}
            {cmp ? v[cmp.verdict] : v.first}
          </span>
        </span>
      </Link>
    </li>
  );
}
