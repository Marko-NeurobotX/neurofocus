"use client";

import { useState } from "react";
import { AttentionLine } from "@/components/attention/attention-line";
import { AccountAnalytics } from "@/components/insights/account-analytics";
import { inAccount } from "@/data/auth";
import { ExerciseTrend, FocusBars } from "@/components/charts/lazy";
import { honestDomain } from "@/components/training/journey/format";
import { Button } from "@/components/ui/button";
import { DemoTag, PageHeader, SectionTitle, Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { useAuth, useExerciseCopyLookup, useIntlLocale, useMessages, useRecords } from "@/data/hooks";
import { EXERCISE_META } from "@/domain/exercises";
import type { DataSource } from "@/domain/types";
import { lastNDays } from "@/lib/dates";
import { dominantConfig, focusMinutesByDay, inLastDays, originShare, totalFocusMinutes, triggerCounts } from "@/lib/stats";

type Range = "7" | "14" | "30";

export function InsightsScreen() {
  const m = useMessages();
  const locale = useIntlLocale();
  const records = useRecords();
  const copyOf = useExerciseCopyLookup();
  const [range, setRange] = useState<Range>("14");
  const [historyCount, setHistoryCount] = useState(8);
  const [showTable, setShowTable] = useState(false);
  const [sourceChoice, setSourceChoice] = useState<DataSource | null>(null);
  const authStatus = useAuth().status;
  const signedIn = inAccount(authStatus);

  if (!records.ready) {
    return (
      <div className="flex flex-col gap-8" aria-busy>
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-64 w-full" />
      </div>
    );
  }

  // One source at a time: the user's records or the demo example, never summed together.
  const demoAvailable = records.showDemo;
  // Signed-in users start on their own account view (with honest empty states); the example is one click away.
  const source: DataSource = sourceChoice ?? (records.hasUserData || !demoAvailable || signedIn ? "user" : "demo");
  const view = {
    sessions: records.sessions.filter((r) => r.source === source),
    distractions: records.distractions.filter((r) => r.source === source),
    exerciseResults: records.exerciseResults.filter((r) => r.source === source),
  };
  // Signed in and online, with the user's own data: one source of numbers — the server.
  // Otherwise (guest, offline, expired session, or the demo example): this device's data, labelled as such.
  const serverMode = authStatus === "signed-in" && source === "user";
  const deviceNote = source === "demo" ? null : signedIn ? m.insights.deviceAccountNote : m.insights.deviceGuestNote;
  const days = Number(range);
  const sessions = inLastDays(view.sessions, (s) => s.startedAt, days);
  const distractions = inLastDays(view.distractions, (d) => d.at, days);
  const buckets = focusMinutesByDay(sessions, lastNDays(days));
  const triggers = triggerCounts(distractions);
  const maxTrigger = Math.max(1, ...triggers.map((t) => t.total));
  const share = originShare(distractions);
  const shortDate = (d: Date | string) => new Date(d).toLocaleDateString(locale, { day: "numeric", month: "numeric" });
  const offsetsBySession = new Map<string, number[]>();
  for (const d of view.distractions) {
    if (d.sessionId && d.offsetSeconds !== undefined) {
      offsetsBySession.set(d.sessionId, [...(offsetsBySession.get(d.sessionId) ?? []), d.offsetSeconds]);
    }
  }

  return (
    <div className="flex flex-col gap-14">
      <PageHeader
        title={m.insights.title}
        lead={m.insights.lead}
        actions={
          serverMode ? undefined : (
          <Segmented<Range>
            label={m.insights.rangeLabel}
            hideLabel
            size="sm"
            value={range}
            onChange={setRange}
            options={(["7", "14", "30"] as const).map((r) => ({ value: r, label: m.insights.ranges[r] }))}
          />
          )
        }
      />

      <div className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-4 md:flex-row md:items-center md:justify-between">
        {demoAvailable ? (
          <Segmented<DataSource>
            label={m.insights.sourceLabel}
            size="sm"
            value={source}
            onChange={setSourceChoice}
            options={[
              { value: "user", label: m.insights.sourceUser },
              { value: "demo", label: m.insights.sourceDemo },
            ]}
          />
        ) : (
          <span className="text-sm font-semibold">{m.insights.sourceUser}</span>
        )}
        <p className="max-w-[56ch] text-sm text-ink-muted">{source === "demo" ? m.insights.sourceDemoNote : m.insights.sourceUserNote}</p>
      </div>

      {/* Server-side analytics of the account; only the user's own records, never demo data. */}
      {signedIn && source === "user" ? <AccountAnalytics /> : null}

      {!serverMode && deviceNote ? (
        <p data-testid="device-view-note" className="rounded-[var(--radius-lg)] border border-dashed border-line-strong px-4 py-3 text-sm text-ink-muted">
          {deviceNote}
        </p>
      ) : null}

      {serverMode ? null : (
      <>
      <section aria-labelledby="focus-t" className="flex flex-col gap-5">
        <SectionTitle id="focus-t" aside={<span className="tnum text-sm text-ink-muted">{m.insights.focusTotal(totalFocusMinutes(sessions))}</span>}>
          {m.insights.focusTitle}
        </SectionTitle>
        {sessions.length === 0 ? (
          <p className="text-ink-muted">{m.insights.focusEmpty}</p>
        ) : (
          <FocusBars data={buckets} label={m.insights.focusChartLabel} formatTick={shortDate} height={240} />
        )}
        <div>
          <Button variant="quiet" size="sm" onClick={() => setShowTable((v) => !v)} aria-expanded={showTable}>
            {m.insights.tableToggle}
          </Button>
          {showTable ? (
            <div className="mt-3 max-h-72 overflow-auto rounded-[12px] border border-line">
              <table className="w-full text-sm tnum">
                <thead className="sticky top-0 bg-surface text-left text-ink-muted">
                  <tr>
                    <th className="px-4 py-2 font-medium">{m.insights.tableDate}</th>
                    <th className="px-4 py-2 text-right font-medium">{m.insights.tableMine}</th>
                    <th className="px-4 py-2 text-right font-medium">{m.insights.tableDemo}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {buckets.map((b) => (
                    <tr key={b.key}>
                      <td className="px-4 py-2">{shortDate(b.date)}</td>
                      <td className="px-4 py-2 text-right">{b.mine}</td>
                      <td className="px-4 py-2 text-right text-ink-muted">{b.demo}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid gap-14 lg:grid-cols-2 lg:gap-16">
        <section aria-labelledby="dist-t" className="flex flex-col gap-5">
          <SectionTitle id="dist-t">{m.insights.distractionsTitle}</SectionTitle>
          <p className="text-sm text-ink-muted">{m.insights.distractionsLead}</p>
          {triggers.length === 0 ? (
            <p className="text-ink-muted">{m.insights.distractionsEmpty}</p>
          ) : (
            <>
              <ul className="flex flex-col gap-3">
                {triggers.map((t) => (
                  <li key={t.trigger} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3 text-sm">
                    <span className="truncate">{m.triggers[t.trigger]}</span>
                    <span className="flex h-3 gap-[2px]" aria-hidden>
                      {t.mine > 0 ? <span className="rounded-l-[3px] bg-reed" style={{ width: `${(t.mine / maxTrigger) * 100}%` }} /> : null}
                      {t.demo > 0 ? (
                        <span className="hatch rounded-r-[3px] border border-line-strong" style={{ width: `${(t.demo / maxTrigger) * 100}%` }} />
                      ) : null}
                    </span>
                    <span className="tnum text-right text-ink-muted">{t.total}</span>
                  </li>
                ))}
              </ul>
              <p className="text-sm text-ink-muted">{m.insights.originSplit(share.internal, share.external)}</p>
            </>
          )}
        </section>

        <section aria-labelledby="ex-t" className="flex flex-col gap-6">
          <SectionTitle id="ex-t">{m.insights.exercisesTitle}</SectionTitle>
          <p className="text-sm text-ink-muted">{m.insights.exercisesLead}</p>
          {(() => {
            const shown = EXERCISE_META.map((ex) => {
              const key = dominantConfig(view.exerciseResults, ex.id);
              const series = key ? view.exerciseResults.filter((r) => r.configKey === key).toSorted((a, b) => a.completedAt.localeCompare(b.completedAt)).slice(-12) : [];
              return { ex, series };
            }).filter((x) => x.series.length >= 2);
            if (shown.length === 0) return <p className="text-sm text-ink-muted">{m.insights.exercisesEmpty}</p>;
            return shown.map(({ ex, series }) => {
              const copy = copyOf(ex.id);
              const pm = series.at(-1)!.primaryMetric;
              const mc = copy.metrics[pm];
              const last = series.at(-1)!;
              return (
                <div key={ex.id} className="flex flex-col gap-2 border-t border-line pt-4">
                  <div className="flex items-baseline justify-between gap-4">
                    <h3 className="font-medium">{copy.title}</h3>
                    <span className="text-sm text-ink-muted">{m.insights.exerciseAttempts(series.length)}</span>
                  </div>
                  <p className="text-xs text-ink-muted">
                    {mc?.label}, {m.training.levels[last.difficulty.level].toLowerCase()}
                    {last.variant ? `, ${copy.variants?.[last.variant]?.label.toLowerCase()}` : ""}
                    {mc?.better ? ` (${mc.better === "lower" ? m.insights.lowerBetter : m.insights.higherBetter})` : ""}
                  </p>
                  <ExerciseTrend
                    data={series.map((r) => ({
                      id: r.id,
                      tick: shortDate(r.completedAt),
                      score: Math.round((r.metrics[pm] ?? 0) * (mc?.unit === "pct" ? 100 : 1) * 10) / 10,
                      demo: r.source === "demo",
                    }))}
                    label={`${copy.title}: ${mc?.label}`}
                    unit={mc?.unit === "pct" ? "%" : mc?.unit === "ms" || mc?.unit === "msPerItem" ? "ms" : ""}
                    height={140}
                    domain={honestDomain(series.map((r) => (r.metrics[pm] ?? 0) * (mc?.unit === "pct" ? 100 : 1)), mc?.unit)}
                  />
                </div>
              );
            });
          })()}
        </section>
      </div>

      </>
      )}

      <section aria-labelledby="hist-t" className="flex flex-col gap-4">
        <SectionTitle id="hist-t">{m.insights.historyTitle}</SectionTitle>
        {view.sessions.length === 0 ? (
          <p className="text-ink-muted">{m.insights.historyEmpty}</p>
        ) : (
          <>
            <ul className="flex flex-col divide-y divide-line border-y border-line">
              {view.sessions.slice(0, historyCount).map((s) => {
                const offsets = offsetsBySession.get(s.id) ?? [];
                const meta = m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes);
                return (
                  <li key={s.id} className="grid gap-3 py-4 md:grid-cols-[1fr_minmax(200px,320px)] md:items-center md:gap-8">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <div className="flex items-center gap-2">
                        <span className="truncate font-medium">{s.goal || m.focus.noGoal}</span>
                        {s.source === "demo" ? <DemoTag label={m.common.demo} /> : null}
                      </div>
                      <span className="tnum text-sm text-ink-muted">
                        {new Date(s.startedAt).toLocaleString(locale, { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        , {meta}, {m.common.distractions(offsets.length)}
                      </span>
                    </div>
                    <AttentionLine
                      plannedSeconds={s.plannedMinutes * 60}
                      focusedSeconds={s.focusedSeconds}
                      offsets={offsets}
                      demo={s.source === "demo"}
                      label={`${meta}, ${m.common.distractions(offsets.length)}`}
                    />
                  </li>
                );
              })}
            </ul>
            {view.sessions.length > historyCount ? (
              <Button variant="secondary" className="w-fit" onClick={() => setHistoryCount((c) => c + 10)}>
                {m.insights.showMore}
              </Button>
            ) : null}
          </>
        )}
      </section>
    </div>
  );
}
