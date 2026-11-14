"use client";

import { ChevronRight, FlaskConical, Hourglass } from "lucide-react";
import Link from "next/link";
import { CategoryMark } from "@/components/training/category-mark";
import { ExerciseGlyph } from "@/components/training/exercise-glyph";
import { formatMetric } from "@/components/training/journey/format";
import { DemoTag, PageHeader } from "@/components/ui/misc";
import { useAppState, useMessages, useRecords } from "@/data/hooks";
import { activeProgramRun, completedToday } from "@/data/program-actions";
import { CATEGORIES, EXERCISE_META, exerciseHref } from "@/domain/exercises";
import { PROGRAM_IDS } from "@/domain/programs";
import { getExerciseCopy } from "@/i18n";

export function TrainingLibrary() {
  const m = useMessages();
  const records = useRecords();
  const { data } = useAppState();
  const active = activeProgramRun(data.programRuns);

  return (
    <div className="flex flex-col gap-14">
      <PageHeader
        title={m.training.title}
        lead={m.training.lead}
        actions={
          <Link href="/science" className="inline-flex h-10 items-center gap-2 rounded-full border border-line-strong px-4 text-sm font-medium hover:border-ink-muted">
            <FlaskConical className="size-4" aria-hidden />
            {m.training.scienceLink}
          </Link>
        }
      />

      <section id="programs" aria-labelledby="programs-title" className="flex flex-col gap-4 scroll-mt-20">
        <div className="flex flex-col gap-1.5">
          <h2 id="programs-title" className="text-lg font-semibold">
            {m.training.programs.title}
          </h2>
          <p className="max-w-[62ch] text-sm text-ink-muted">{m.training.programs.lead}</p>
        </div>
        <ul className="grid gap-x-10 border-y border-line md:grid-cols-2">
          {PROGRAM_IDS.map((p) => {
            const done = completedToday(data.programRuns, p);
            const inProgress = active?.programId === p;
            return (
              <li key={p} className="border-b border-line last:border-b-0 md:[&:nth-last-child(2)]:border-b-0">
                <Link href={`/training/programs/${p}`} className="group flex items-center justify-between gap-4 py-4">
                  <span className="flex flex-col gap-0.5">
                    <span className="font-medium group-hover:text-accent">{m.training.programs.items[p].title}</span>
                    <span className="text-sm text-ink-muted">{m.training.programs.items[p].body}</span>
                    {done || inProgress ? (
                      <span className="mt-1 text-xs font-medium text-accent">{done ? m.training.programs.doneToday : m.training.programs.continue}</span>
                    ) : null}
                  </span>
                  <ChevronRight className="size-5 shrink-0 text-ink-muted" aria-hidden />
                </Link>
              </li>
            );
          })}
        </ul>
      </section>

      {CATEGORIES.map((cat) => (
        <section key={cat} aria-labelledby={`cat-${cat}`} className="flex flex-col gap-4">
          <div className="flex flex-col gap-1.5">
            <h2 id={`cat-${cat}`} className="flex items-center gap-2.5 text-lg font-semibold">
              <CategoryMark category={cat} className="size-3.5" />
              {m.training.categories[cat].title}
            </h2>
            <p className="text-sm text-ink-muted">{m.training.categories[cat].body}</p>
          </div>
          <ul className="flex flex-col divide-y divide-line border-y border-line">
            {EXERCISE_META.filter((e) => e.category === cat).map((e) => {
              const copy = getExerciseCopy(data.preferences.locale, e.id);
              const last = records.exerciseResults.find((r) => r.exerciseId === e.id);
              const pm = last?.primaryMetric;
              return (
                <li key={e.id}>
                  <Link href={exerciseHref(e.id)} className="group grid grid-cols-[64px_1fr] items-center gap-x-5 gap-y-2 py-5 md:grid-cols-[64px_1fr_200px_24px] md:gap-x-7">
                    <ExerciseGlyph id={e.id} />
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="font-semibold group-hover:text-accent">{copy.title}</span>
                      <span className="text-sm text-ink-muted">{copy.summary}</span>
                      <span className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-ink-muted">
                        <span className="inline-flex items-center gap-1.5" title={m.training.evidenceHelp[e.evidence]}>
                          <FlaskConical className="size-3.5" aria-hidden />
                          {m.training.evidence[e.evidence]}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Hourglass className="size-3.5" aria-hidden />
                          {m.training.minutes(e.minutes)}
                        </span>
                      </span>
                    </div>
                    <div className="col-start-2 flex flex-col gap-0.5 text-sm md:col-start-auto">
                      <span className="text-xs text-ink-muted">{m.training.lastResult}</span>
                      {last && pm ? (
                        <span className="flex flex-wrap items-center gap-x-2">
                          <span className="tnum font-semibold">{formatMetric(m, copy.metrics[pm], last.metrics[pm])}</span>
                          <span className="text-xs text-ink-muted">{copy.metrics[pm]?.label}</span>
                          {last.source === "demo" ? <DemoTag label={m.common.demo} /> : null}
                        </span>
                      ) : (
                        <span className="text-ink-muted">{m.training.noResult}</span>
                      )}
                    </div>
                    <ChevronRight className="hidden size-5 text-ink-muted transition-transform group-hover:translate-x-0.5 md:block" aria-hidden />
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}

      <p className="max-w-[62ch] text-sm text-ink-muted">{m.common.notMedical}</p>
    </div>
  );
}
