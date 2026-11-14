"use client";

import { Check, ChevronLeft, Timer } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CategoryMark } from "@/components/training/category-mark";
import { Button } from "@/components/ui/button";
import { PageHeader, Skeleton } from "@/components/ui/misc";
import { useAppState, useIntlLocale, useMessages } from "@/data/hooks";
import { activeProgramRun, completedToday, nextStepIndex, programActions } from "@/data/program-actions";
import { exerciseHref, getExerciseMeta } from "@/domain/exercises";
import { programSteps } from "@/domain/programs";
import type { ProgramId, ProgramStep } from "@/domain/types";
import { getExerciseCopy } from "@/i18n";
import { cn } from "@/lib/utils";

function stepHref(s: ProgramStep) {
  return s.kind === "focus" ? "/focus" : exerciseHref(s.exerciseId);
}

export function ProgramScreen({ id }: { id: ProgramId }) {
  const m = useMessages();
  const locale = useIntlLocale();
  const router = useRouter();
  const { ready, data } = useAppState();
  if (!ready) return <Skeleton className="h-80 w-full" />;

  const p = m.training.programs;
  const active = activeProgramRun(data.programRuns);
  const run = active?.programId === id ? active : null;
  const otherActive = active && active.programId !== id ? active : null;
  const steps = run?.steps ?? programSteps(id, new Date());
  const next = run ? nextStepIndex(run) : 0;
  const doneToday = completedToday(data.programRuns, id);
  const finished = data.programRuns.filter((r) => r.programId === id && r.completedAt).slice(0, 8);

  const label = (s: ProgramStep) => {
    if (s.kind === "focus") return p.stepFocus(s.minutes);
    const copy = getExerciseCopy(data.preferences.locale, s.exerciseId);
    const variant = s.variant ? copy.variants?.[s.variant]?.label : null;
    return `${copy.title}, ${m.training.levels[s.level].toLowerCase()}${variant ? `, ${variant.toLowerCase()}` : ""}`;
  };

  return (
    <div className="flex max-w-3xl flex-col gap-10">
      <Link href="/training#programs" className="-ml-2 inline-flex h-9 w-fit items-center gap-1 rounded-full px-2 text-sm font-medium text-ink-muted hover:text-ink">
        <ChevronLeft className="size-4" aria-hidden />
        {m.training.toLibrary}
      </Link>
      <PageHeader title={p.items[id].title} lead={p.items[id].body} />

      <ol className="flex flex-col divide-y divide-line border-y border-line">
        {steps.map((s, i) => {
          const done = run ? run.completed[i] !== null : false;
          const isNext = run ? i === next : false;
          return (
            <li key={i} className={cn("flex items-center gap-4 py-4", isNext && "font-medium")}>
              <span
                className={cn(
                  "tnum flex size-8 shrink-0 items-center justify-center rounded-full text-sm",
                  done ? "bg-accent text-accent-ink" : isNext ? "border-2 border-accent text-accent" : "bg-surface-2 text-ink-muted",
                )}
              >
                {done ? <Check className="size-4" aria-hidden /> : i + 1}
              </span>
              {s.kind === "exercise" ? <CategoryMark category={getExerciseMeta(s.exerciseId).category} /> : <Timer className="size-3.5 text-ink-muted" aria-hidden />}
              <span className="flex-1">{label(s)}</span>
              <span className="text-sm text-ink-muted">{done ? p.stepDone : isNext ? p.stepNext : ""}</span>
            </li>
          );
        })}
      </ol>

      {doneToday && !run ? (
        <p className="rounded-[14px] bg-accent-soft/60 px-4 py-3 text-ink">{p.restNote}</p>
      ) : (
        <div className="flex flex-wrap gap-3">
          <Button
            size="lg"
            disabled={!!otherActive}
            onClick={async () => {
              const r = run ?? (await programActions.start(id));
              // A failed save is announced globally; stay on this page.
              if (r) router.push(stepHref(r.steps[run ? next : 0]));
            }}
          >
            {run ? p.continue : p.start}
          </Button>
          {run ? (
            <Button size="lg" variant="ghost" onClick={() => void programActions.abandon(run)}>
              {p.abandon}
            </Button>
          ) : null}
          {otherActive ? (
            <p className="w-full text-sm text-ink-muted">
              {m.training.overview.programStep(nextStepIndex(otherActive) + 1, otherActive.steps.length, p.items[otherActive.programId].title)}
            </p>
          ) : null}
        </div>
      )}

      <p className="max-w-[62ch] text-sm text-ink-muted">{p.disclaimer}</p>

      <section aria-labelledby="prog-hist" className="flex flex-col gap-3">
        <h2 id="prog-hist" className="font-semibold">
          {p.history}
        </h2>
        {finished.length === 0 ? (
          <p className="text-sm text-ink-muted">{p.historyEmpty}</p>
        ) : (
          <ul className="flex flex-col gap-1 text-sm text-ink-muted">
            {finished.map((r) => (
              <li key={r.id} className="tnum">
                {new Date(r.completedAt!).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}, {p.steps(r.steps.length)}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
