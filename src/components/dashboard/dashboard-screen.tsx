"use client";

import { ChevronRight, Play } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AttentionLine } from "@/components/attention/attention-line";
import { FocusBars } from "@/components/charts/lazy";
import { DemoNotice } from "@/components/shared/demo-notice";
import { RecentActivity } from "@/components/shared/recent-activity";
import { Button, ButtonLink } from "@/components/ui/button";
import { Input } from "@/components/ui/field";
import { DemoTag, Metric, SectionTitle, Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import {
  useActiveFocus,
  useAppState,
  useMessages,
  useRecords,
} from "@/data/hooks";
import { focusActions } from "@/data/focus-actions";
import { FOCUS_PRESETS } from "@/domain/catalog";
import { PROGRAM_IDS } from "@/domain/programs";
import { completedToday } from "@/data/program-actions";
import { partOfDay, startOfWeek } from "@/lib/dates";
import { focusMinutesByDay, sessionsOn, totalFocusMinutes, weekDays } from "@/lib/stats";

export function DashboardScreen() {
  const m = useMessages();
  const router = useRouter();
  const { ready, data } = useAppState();
  const records = useRecords();
  const active = useActiveFocus();
  const [goal, setGoal] = useState("");
  const [minutes, setMinutes] = useState<string | null>(null);
  const chosen = minutes ?? String(data.preferences.defaultFocusMinutes);

  if (!ready) {
    return (
      <div className="flex flex-col gap-8" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-44 w-full" />
        <Skeleton className="h-60 w-full" />
      </div>
    );
  }

  const now = new Date();
  const today = sessionsOn(records.sessions, now);
  const todayMinutes = totalFocusMinutes(today);
  const weekStart = startOfWeek(now).toISOString();
  const weekSessions = records.sessions.filter((s) => s.startedAt >= weekStart);
  const weekResisted = records.distractions.filter(
    (d) => d.kind === "urge" && d.outcome === "resisted" && d.at >= weekStart,
  ).length;
  const weekBuckets = focusMinutesByDay(records.sessions, weekDays(now));
  const durationOptions = [...new Set([...FOCUS_PRESETS, data.preferences.defaultFocusMinutes])]
    .sort((a, b) => a - b)
    .map((p) => ({ value: String(p), label: m.common.minutes(p) }));
  const interruptionsBySession = new Map<string, number[]>();
  for (const d of records.distractions) {
    if (d.sessionId && d.offsetSeconds !== undefined) {
      interruptionsBySession.set(d.sessionId, [...(interruptionsBySession.get(d.sessionId) ?? []), d.offsetSeconds]);
    }
  }

  const start = (e: FormEvent) => {
    e.preventDefault();
    focusActions.start(goal, Number(chosen));
    router.push("/focus");
  };

  return (
    <div className="flex flex-col gap-12">
      <header className="flex flex-col gap-2.5">
        <h1 className="text-[1.75rem] font-semibold leading-tight md:text-[2.25rem]">
          {m.dashboard.greeting(partOfDay(now), data.profile.name)}
        </h1>
        <p className="text-[1.0625rem] text-ink-muted">
          {today.length ? m.dashboard.leadSome(todayMinutes, today.length) : m.dashboard.leadEmpty}
        </p>
      </header>

      {/* The one elevated area: starting focus is the primary job. */}
      <section aria-label={m.dashboard.start} className="rounded-[var(--radius-xl)] bg-surface p-5 shadow-lift md:p-8">
        {active ? (
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-col gap-1">
              <span className="text-sm text-ink-muted">{m.focus.goalLabel}</span>
              <span className="text-lg font-semibold">{active.goal || m.focus.noGoal}</span>
            </div>
            <ButtonLink href="/focus" size="lg">
              <Play aria-hidden />
              {m.dashboard.continueSession}
            </ButtonLink>
          </div>
        ) : (
          <form onSubmit={start} className="flex flex-col gap-5">
            <label htmlFor="quick-goal" className="text-lg font-semibold">
              {m.dashboard.goalLabel}
            </label>
            <Input
              id="quick-goal"
              value={goal}
              maxLength={120}
              autoComplete="off"
              onChange={(e) => setGoal(e.target.value)}
              placeholder={m.dashboard.goalPlaceholder}
              className="h-14 text-base"
            />
            <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
              <Segmented label={m.focus.durationLabel} hideLabel size="sm" value={chosen} onChange={setMinutes} options={durationOptions} />
              <Button type="submit" size="lg" className="w-full md:w-auto">
                <Play aria-hidden />
                {m.dashboard.start}
              </Button>
            </div>
          </form>
        )}
      </section>

      <div className="grid gap-12 lg:grid-cols-[1.35fr_1fr] lg:gap-16">
        <div className="flex flex-col gap-12">
          <section className="flex flex-col gap-5" aria-labelledby="today-title">
            <SectionTitle id="today-title">{m.dashboard.todayTitle}</SectionTitle>
            {today.length === 0 ? (
              <p className="text-ink-muted">{m.dashboard.todayEmpty}</p>
            ) : (
              <ul className="flex flex-col gap-5">
                {today.map((s) => {
                  const offsets = interruptionsBySession.get(s.id) ?? [];
                  return (
                    <li key={s.id} className="flex flex-col gap-2.5">
                      <div className="flex items-baseline justify-between gap-4 text-sm">
                        <span className="truncate font-medium">{s.goal || m.focus.noGoal}</span>
                        <span className="tnum shrink-0 text-ink-muted">
                          {m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes)}
                        </span>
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
            )}
          </section>

          <section className="flex flex-col gap-6" aria-labelledby="week-title">
            <SectionTitle
              id="week-title"
              aside={
                <Link href="/insights" className="text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline">
                  {m.dashboard.seeAll}
                </Link>
              }
            >
              <span className="flex items-center gap-2">
                {m.dashboard.weekTitle}
                {records.showDemo ? <DemoTag label={m.common.demo} /> : null}
              </span>
            </SectionTitle>
            <dl className="grid grid-cols-3 gap-4">
              <Metric value={totalFocusMinutes(weekSessions)} label={m.dashboard.weekFocus} />
              <Metric value={weekSessions.length} label={m.dashboard.weekSessions} />
              <Metric value={weekResisted} label={m.dashboard.weekUrges} />
            </dl>
            <FocusBars
              data={weekBuckets}
              label={m.dashboard.weekChartLabel}
              formatTick={(d) => m.dates.weekdaysShort[d.getDay()]}
              height={180}
            />
            {records.showDemo || !records.hasUserData ? <DemoNotice /> : null}
          </section>
        </div>

        <div className="flex flex-col gap-12">
          <section className="flex flex-col gap-3" aria-labelledby="train-title">
            <SectionTitle id="train-title">{m.dashboard.trainingTitle}</SectionTitle>
            <p className="text-sm text-ink-muted">{m.dashboard.trainingLead}</p>
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {PROGRAM_IDS.map((p) => (
                <li key={p}>
                  <Link href={`/training/programs/${p}`} className="group flex items-center justify-between gap-4 py-4">
                    <span className="flex flex-col gap-0.5">
                      <span className="font-medium">{m.training.programs.items[p].title}</span>
                      <span className="text-sm text-ink-muted">{m.training.programs.items[p].body}</span>
                      {completedToday(data.programRuns, p) ? (
                        <span className="text-xs font-medium text-accent">{m.training.programs.doneToday}</span>
                      ) : null}
                    </span>
                    <ChevronRight
                      className="size-5 text-ink-muted transition-transform duration-[var(--dur)] group-hover:translate-x-0.5"
                      aria-hidden
                    />
                  </Link>
                </li>
              ))}
            </ul>
            <Link href="/training" className="w-fit text-sm font-medium text-ink-muted underline-offset-4 hover:text-ink hover:underline">
              {m.dashboard.trainingAll}
            </Link>
          </section>

          <section className="flex flex-col gap-2" aria-labelledby="recent-title">
            <SectionTitle id="recent-title">{m.dashboard.recentTitle}</SectionTitle>
            <RecentActivity records={records} limit={5} />
          </section>
        </div>
      </div>
    </div>
  );
}
