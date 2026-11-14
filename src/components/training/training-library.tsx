"use client";

import { ChevronRight, FlaskConical, Hourglass, Signal } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { CATEGORY_CLASSES, CategoryChip, CategoryEmblem, CategoryMark } from "@/components/training/category";
import { ExerciseGlyph } from "@/components/training/exercise-glyph";
import { formatMetric } from "@/components/training/journey/format";
import { PageHeader } from "@/components/ui/misc";
import { useAppState, useExerciseCopyLookup, useMessages } from "@/data/hooks";
import { activeProgramRun, completedToday } from "@/data/program-actions";
import { CATEGORIES, EXERCISE_META, exerciseHref, type ExerciseMeta } from "@/domain/exercises";
import { PROGRAM_IDS } from "@/domain/programs";
import type { ExerciseCategory } from "@/domain/types";
import { CORE_EXERCISES } from "@/lib/recommend";
import { cn } from "@/lib/utils";

type Filter = "all" | ExerciseCategory;

export function TrainingLibrary() {
  const m = useMessages();
  const t = m.training;
  const copyOf = useExerciseCopyLookup();
  const { data } = useAppState();
  const active = activeProgramRun(data.programRuns);
  const [filter, setFilter] = useState<Filter>("all");
  const shown = filter === "all" ? CATEGORIES : [filter];

  const lastResult = (id: ExerciseMeta["id"]) => data.exerciseResults.find((r) => r.exerciseId === id);

  return (
    <div className="flex flex-col gap-12">
      <PageHeader
        title={t.title}
        lead={t.lead}
        actions={
          <Link href="/science" className="inline-flex h-11 items-center gap-2 rounded-full border border-line-strong bg-surface px-4 text-sm font-semibold hover:border-ink-muted">
            <FlaskConical className="size-4" aria-hidden />
            {t.scienceLink}
          </Link>
        }
      />

      {/* Category filter: sticky on small screens so it is always one tap away. */}
      <div className="sticky top-14 z-20 -mx-4 bg-bg/95 px-4 py-2 backdrop-blur md:-mx-8 md:px-8 lg:static lg:mx-0 lg:bg-transparent lg:p-0 lg:backdrop-blur-none">
        <div role="group" aria-label={t.filterLabel} className="flex gap-2 overflow-x-auto pb-1 [scrollbar-width:none] lg:flex-wrap lg:overflow-visible">
          {(["all", ...CATEGORIES] as Filter[]).map((f) => {
            const on = filter === f;
            const count = f === "all" ? EXERCISE_META.length : EXERCISE_META.filter((e) => e.category === f).length;
            return (
              <button
                key={f}
                type="button"
                aria-pressed={on}
                onClick={() => setFilter(f)}
                className={cn(
                  "inline-flex h-11 shrink-0 items-center gap-2 rounded-full border px-4 text-sm font-semibold transition-colors duration-[var(--dur)]",
                  on ? "border-ink bg-ink text-bg" : "border-line bg-surface text-ink hover:border-line-strong",
                )}
              >
                {f === "all" ? null : <CategoryMark category={f} className="size-3.5" />}
                {f === "all" ? t.filterAll : t.categories[f].title}
                <span className={cn("tnum text-xs", on ? "text-bg/70" : "text-ink-muted")}>{count}</span>
              </button>
            );
          })}
        </div>
      </div>

      {filter === "all" ? (
        <section aria-labelledby="core" className="flex flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="core" className="text-[1.5rem] font-bold">
              {t.coreTitle}
            </h2>
            <p className="text-sm text-ink-muted">{t.coreLead}</p>
          </div>
          <ul className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {CORE_EXERCISES.map((id) => {
              const meta = EXERCISE_META.find((e) => e.id === id)!;
              const copy = copyOf(id);
              const k = CATEGORY_CLASSES[meta.category];
              return (
                <li key={id}>
                  <Link
                    href={exerciseHref(id)}
                    className={cn("group relative flex h-full min-h-[190px] flex-col justify-between gap-4 overflow-hidden rounded-[var(--radius-xl)] p-4 transition-transform duration-[var(--dur)] hover:-translate-y-0.5 md:p-5", k.soft)}
                  >
                    <span aria-hidden className="lab-grid absolute inset-0 opacity-50" />
                    <span className="relative flex items-start justify-between gap-2">
                      <CategoryEmblem category={meta.category} className="size-11" />
                      <ChevronRight className="size-5 text-ink-muted transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </span>
                    <span className="relative flex flex-col gap-1">
                      <span className={cn("text-xs font-bold", k.ink)}>{t.categories[meta.category].title}</span>
                      <span className="font-display text-lg font-bold leading-tight md:text-xl">{copy.title}</span>
                      <span className="hidden text-sm text-ink-muted sm:block">{copy.summary}</span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {filter === "all" ? (
        <section id="programs" aria-labelledby="programs-title" className="flex scroll-mt-24 flex-col gap-4">
          <div className="flex flex-col gap-1">
            <h2 id="programs-title" className="text-[1.5rem] font-bold">
              {t.programs.title}
            </h2>
            <p className="max-w-[62ch] text-sm text-ink-muted">{t.programs.lead}</p>
          </div>
          <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 lg:grid-cols-4">
            {PROGRAM_IDS.map((p) => {
              const done = completedToday(data.programRuns, p);
              const inProgress = active?.programId === p;
              return (
                <li key={p} className="w-[78%] shrink-0 snap-start md:w-auto">
                  <Link href={`/training/programs/${p}`} className="flex h-full flex-col gap-2 rounded-[var(--radius-lg)] border border-line bg-surface p-4 hover:border-line-strong">
                    <span className="font-semibold">{t.programs.items[p].title}</span>
                    <span className="text-sm text-ink-muted">{t.programs.items[p].body}</span>
                    {done || inProgress ? (
                      <span className="mt-auto text-xs font-semibold text-success">{done ? t.programs.doneToday : t.programs.continue}</span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ) : null}

      {shown.map((cat) => {
        const k = CATEGORY_CLASSES[cat];
        return (
          <section key={cat} aria-labelledby={`cat-${cat}`} className="flex flex-col gap-4">
            <div className={cn("flex items-center gap-4 rounded-[var(--radius-lg)] p-4 md:p-5", k.soft)}>
              <CategoryEmblem category={cat} className="size-11" />
              <div className="flex flex-col gap-0.5">
                <h2 id={`cat-${cat}`} className={cn("text-lg font-bold md:text-xl", k.ink)}>
                  {t.categories[cat].title}
                </h2>
                <p className="text-sm text-ink-muted">{t.categories[cat].body}</p>
              </div>
            </div>
            <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
              {EXERCISE_META.filter((e) => e.category === cat).map((e) => {
                const copy = copyOf(e.id);
                const last = lastResult(e.id);
                const pm = last?.primaryMetric;
                return (
                  <li key={e.id}>
                    <Link
                      href={exerciseHref(e.id)}
                      className="group flex h-full flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 transition-colors duration-[var(--dur)] hover:border-line-strong"
                    >
                      <span className="flex items-start gap-3.5">
                        <ExerciseGlyph id={e.id} />
                        <span className="flex min-w-0 flex-col gap-1">
                          <span className="flex flex-wrap items-center gap-2">
                            <span className="font-semibold group-hover:text-accent-hover dark:group-hover:text-accent">{copy.title}</span>
                            {CORE_EXERCISES.includes(e.id) ? <CategoryChip category={cat} label={t.coreBadge} className="h-6 px-2" /> : null}
                          </span>
                          <span className="text-sm text-ink-muted">{copy.summary}</span>
                        </span>
                      </span>
                      <span className="mt-auto flex flex-wrap items-center gap-x-4 gap-y-1.5 border-t border-line pt-3 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1.5">
                          <Signal className="size-3.5" aria-hidden />
                          {t.levelsCount(e.levels.length)}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Hourglass className="size-3.5" aria-hidden />
                          {t.minutes(e.minutes)}
                        </span>
                        <span className="inline-flex items-center gap-1.5" title={t.evidenceHelp[e.evidence]}>
                          <FlaskConical className="size-3.5" aria-hidden />
                          {t.evidence[e.evidence]}
                        </span>
                        {last && pm ? (
                          <span className="ml-auto font-semibold text-ink">
                            {t.lastResult}: <span className="tnum">{formatMetric(m, copy.metrics[pm], last.metrics[pm])}</span>
                          </span>
                        ) : null}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}

      <p className="max-w-[62ch] text-sm text-ink-muted">{m.common.notMedical}</p>
    </div>
  );
}
