"use client";

import { Clock, ShieldCheck, Target, Trash } from "lucide-react";
import { useState } from "react";
import { HourBlocks } from "@/components/charts/hour-blocks";
import { Button, IconButton } from "@/components/ui/button";
import { DemoTag, PageHeader, SectionTitle, Skeleton } from "@/components/ui/misc";
import { useActions, useAppState, useIntlLocale, useMessages, useSyncState } from "@/data/hooks";
import { dayKey } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { inLastDays, peakWindow, resistedPercent, triggerCounts, urgesByBlock } from "@/lib/stats";
import { UrgeForm } from "./urge-form";

const PAGE = 12;

export function BalanceScreen() {
  const m = useMessages();
  const locale = useIntlLocale();
  // The journal and its insights describe the user's own behaviour only; no demo examples here.
  const { ready, data } = useAppState();
  const actions = useActions();
  const sync = useSyncState();
  const [visible, setVisible] = useState(PAGE);

  if (!ready) {
    return (
      <div className="flex flex-col gap-8" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }

  const urges = data.distractions.filter((d) => d.kind === "urge");
  const todayKey = dayKey(new Date());
  const todayUrges = urges.filter((u) => dayKey(u.at) === todayKey);
  const todayTop = triggerCounts(todayUrges)[0];
  const todayResisted = todayUrges.filter((u) => u.outcome === "resisted").length;
  const week = inLastDays(urges, (u) => u.at, 7);
  const weekTop = triggerCounts(week)[0];
  const peak = peakWindow(week);
  const resisted = resistedPercent(week);
  const journal = data.distractions;

  return (
    <div className="flex flex-col gap-12">
      <PageHeader title={m.balance.title} lead={m.balance.lead} />

      <div className="grid gap-12 lg:grid-cols-[1.2fr_1fr] lg:gap-16">
        <section aria-labelledby="log-title" className="flex flex-col gap-6 rounded-[var(--radius-xl)] bg-surface p-5 shadow-lift md:p-8">
          <SectionTitle id="log-title">{m.balance.logTitle}</SectionTitle>
          <UrgeForm />
        </section>

        <div className="flex flex-col gap-10">
          <section aria-labelledby="today-b" className="flex flex-col gap-5">
            <SectionTitle id="today-b">{m.balance.todayTitle}</SectionTitle>
            <dl className="grid grid-cols-3 gap-3">
              <div className="flex flex-col gap-1 rounded-[var(--radius-lg)] bg-cat-control-soft p-4">
                <dd className="tnum font-display text-[1.9rem] font-bold leading-none">{todayUrges.length}</dd>
                <dt className="text-sm text-ink-muted">{m.balance.todayUrges}</dt>
              </div>
              <div className="flex flex-col gap-1 rounded-[var(--radius-lg)] bg-cat-speed-soft p-4">
                <dd className="tnum font-display text-[1.9rem] font-bold leading-none">{todayResisted}</dd>
                <dt className="text-sm text-ink-muted">{m.balance.todayResisted}</dt>
              </div>
              <div className="flex flex-col gap-1 rounded-[var(--radius-lg)] bg-cat-attention-soft p-4">
                <dd className="text-[0.9375rem] font-bold leading-tight">{todayTop ? m.triggers[todayTop.trigger] : m.balance.todayNone}</dd>
                <dt className="text-sm text-ink-muted">{m.balance.todayTop}</dt>
              </div>
            </dl>
          </section>

          <section aria-labelledby="ins-b" className="flex flex-col gap-5">
            <SectionTitle id="ins-b">{m.balance.insightsTitle}</SectionTitle>
            {week.length < 3 ? (
              <p className="text-ink-muted">{m.balance.insightNone}</p>
            ) : (
              <ul className="flex flex-col gap-2.5 leading-relaxed">
                {[
                  weekTop ? { Icon: Target, text: m.balance.insightTop(m.triggers[weekTop.trigger], weekTop.total) } : null,
                  peak ? { Icon: Clock, text: m.balance.insightTime(m.balance.timeWindows[peak]) } : null,
                  resisted !== null ? { Icon: ShieldCheck, text: m.balance.insightResisted(resisted) } : null,
                ]
                  .filter((x): x is { Icon: typeof Target; text: string } => x !== null)
                  .map(({ Icon, text }) => (
                    <li key={text} className="flex gap-3 rounded-[var(--radius-md)] border border-line bg-surface p-3.5">
                      <Icon className="mt-0.5 size-4 shrink-0 text-accent" aria-hidden />
                      {text}
                    </li>
                  ))}
              </ul>
            )}
            <HourBlocks blocks={urgesByBlock(week)} label={m.balance.hourChartLabel} />
            <p className="text-sm text-ink-muted">{m.balance.hourChartLabel}</p>
          </section>
        </div>
      </div>

      <section aria-labelledby="journal" className="flex flex-col gap-4">
        <SectionTitle id="journal">{m.balance.journalTitle}</SectionTitle>
        {journal.length === 0 ? (
          <p className="text-ink-muted">{m.balance.journalEmpty}</p>
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {journal.slice(0, visible).map((d) => (
                <li key={d.id} className="flex items-start gap-4 py-4">
                  <span
                    aria-hidden
                    className={d.kind === "urge" ? "mt-2 size-2 shrink-0 rounded-full bg-reed" : "mt-2 size-2 shrink-0 rounded-[2px] bg-ink-muted"}
                  />
                  <div className="flex min-w-0 flex-1 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                      <span className="font-medium">{m.triggers[d.trigger]}</span>
                      {d.kind === "interruption" ? (
                        <span className="text-sm text-ink-muted">{m.balance.fromFocus}</span>
                      ) : null}
                      {d.outcome ? (
                        <span className="text-sm text-ink-muted">{m.balance.outcomes[d.outcome]}</span>
                      ) : null}
                      {d.intensity ? <span className="text-sm text-ink-muted">{m.balance.intensityValue(d.intensity)}</span> : null}
                      {d.source === "demo" ? <DemoTag label={m.common.demo} /> : null}
                      {sync?.records[d.id] ? (
                        <span
                          data-sync-state={sync.records[d.id].state}
                          className={cn(
                            "rounded-full border px-2 py-0.5 text-xs font-medium",
                            sync.records[d.id].state === "failed" ? "border-danger/50 text-danger" : "border-line-strong text-ink-muted",
                          )}
                        >
                          {sync.records[d.id].state === "failed" ? m.sync.tagFailed : sync.records[d.id].state === "syncing" ? m.sync.tagSyncing : m.sync.tagPending}
                        </span>
                      ) : null}
                    </div>
                    {d.note ? <p className="text-sm text-ink-muted">{d.note}</p> : null}
                    <span className="tnum text-xs text-ink-muted">
                      {new Date(d.at).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                  {d.source === "user" ? (
                    <IconButton label={m.balance.journalDelete} onClick={() => actions.deleteDistraction(d.id)}>
                      <Trash strokeWidth={1.75} aria-hidden />
                    </IconButton>
                  ) : null}
                </li>
              ))}
            </ul>
            {journal.length > visible ? (
              <Button variant="secondary" className="w-fit" onClick={() => setVisible((v) => v + PAGE)}>
                {m.insights.showMore}
              </Button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
