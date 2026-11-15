"use client";

import { useMemo, useState } from "react";
import { HourBlocks } from "@/components/charts/hour-blocks";
import { ExerciseTrend, FocusBars } from "@/components/charts/lazy";
import { formatMetric, honestDomain } from "@/components/training/journey/format";
import { VerificationBadge, verificationState } from "@/components/training/verification-badge";
import { Button } from "@/components/ui/button";
import { SectionTitle, Skeleton } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import {
  type Activity,
  type ConfigGroup,
  type DistractionPatterns,
  type HistoryItem,
  type Loaded,
  type Page,
  type Trend,
  historyPath,
  tzParam,
  useServerData,
} from "@/data/analytics";
import { useAuth, useExerciseCopyLookup, useIntlLocale, useMessages, useSyncState } from "@/data/hooks";
import { EXERCISE_META } from "@/domain/exercises";
import type { DifficultyLevel, ExerciseId } from "@/domain/types";
import { configLabel } from "./config-label";

const PAGE_SIZE = 10;
const LEVELS: DifficultyLevel[] = ["beginner", "intermediate", "advanced", "adaptive"];

function Status<T>({ data, children, skeleton = "h-40" }: { data: Loaded<T>; children: (d: T) => React.ReactNode; skeleton?: string }) {
  const m = useMessages();
  if (data.status === "ready") return <>{children(data.data)}</>;
  if (data.status === "error") return <p className="text-sm text-danger">{m.accountAnalytics.loadFailed}</p>;
  return <Skeleton className={`${skeleton} w-full`} />;
}

/**
 * Server-side analytics for a signed-in account: how often, focus per day/week,
 * a paginated result history with filters, a trend inside one configuration,
 * and when distractions happen. Shown above the page's device-level sections.
 */
export function AccountAnalytics() {
  const m = useMessages();
  const a = m.accountAnalytics;
  const { status } = useAuth();
  const sync = useSyncState();
  if (status !== "signed-in") {
    return (
      <section aria-labelledby="acc-t" className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-line bg-surface p-5">
        <h2 id="acc-t" className="text-lg font-bold">
          {a.title}
        </h2>
        <p data-testid="account-analytics-offline" className="text-sm text-ink-muted">
          {a.offline}
        </p>
      </section>
    );
  }
  return (
    <section aria-labelledby="acc-t" data-testid="account-analytics" className="flex flex-col gap-10">
      <div className="flex flex-col gap-1.5">
        <h2 id="acc-t" className="text-[1.5rem] font-bold">
          {a.title}
        </h2>
        <p className="max-w-[70ch] text-sm text-ink-muted">{a.lead}</p>
        {sync?.pending ? <p className="text-sm font-medium">{a.pending(sync.pending)}</p> : null}
      </div>
      <ActivitySection />
      <HistorySection />
      <TimingSection />
    </section>
  );
}

function ActivitySection() {
  const m = useMessages();
  const a = m.accountAnalytics;
  const locale = useIntlLocale();
  const [range, setRange] = useState<Activity["range"]>("7d");
  const [table, setTable] = useState(false);
  const data = useServerData<Activity>(`analytics/activity/?range=${range}&tz=${tzParam()}`);
  const label = (iso: string, bucket: Activity["bucket"]) =>
    new Date(`${iso}T12:00:00`).toLocaleDateString(locale, bucket === "week" ? { day: "numeric", month: "short" } : { day: "numeric", month: "numeric" });
  return (
    <div className="flex flex-col gap-4">
      <SectionTitle
        id="acc-activity"
        aside={
          <Segmented<Activity["range"]>
            label={a.activityTitle}
            hideLabel
            size="sm"
            value={range}
            onChange={setRange}
            options={(["7d", "month", "week"] as const).map((r) => ({ value: r, label: a.activityRanges[r] }))}
          />
        }
      >
        {a.activityTitle}
      </SectionTitle>
      <Status data={data}>
        {(d) => (
          <>
            <p data-testid="activity-totals" className="text-sm text-ink-muted">
              {a.activityTotals(d.totals.exercises, d.totals.focusSessions, d.totals.focusedMinutes, d.totals.activeBuckets, d.bucket)}
            </p>
            <FocusBars
              data={d.buckets.map((b) => ({ key: b.start, date: new Date(`${b.start}T12:00:00`), mine: Math.round(b.focusedMinutes), demo: 0 }))}
              label={a.activityChart}
              formatTick={(dt) => label(dt.toISOString().slice(0, 10), d.bucket)}
              height={200}
            />
            <div>
              <Button variant="quiet" size="sm" onClick={() => setTable((v) => !v)} aria-expanded={table}>
                {a.tableToggle}
              </Button>
              {table ? (
                <div className="mt-3 max-h-72 overflow-auto rounded-[12px] border border-line">
                  <table className="w-full text-sm tnum">
                    <thead className="sticky top-0 bg-surface text-left text-ink-muted">
                      <tr>
                        {[a.table.period, a.table.exercises, a.table.sessions, a.table.minutes, a.table.urges, a.table.interruptions].map((h, i) => (
                          <th key={h} className={`px-3 py-2 font-medium ${i ? "text-right" : ""}`}>
                            {h}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {d.buckets.map((b) => (
                        <tr key={b.start}>
                          <td className="px-3 py-2">{label(b.start, d.bucket)}</td>
                          <td className="px-3 py-2 text-right">{b.exercises}</td>
                          <td className="px-3 py-2 text-right">{b.focusSessions}</td>
                          <td className="px-3 py-2 text-right">{Math.round(b.focusedMinutes)}</td>
                          <td className="px-3 py-2 text-right">{b.urges}</td>
                          <td className="px-3 py-2 text-right">{b.interruptions}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : null}
            </div>
          </>
        )}
      </Status>
    </div>
  );
}

function HistorySection() {
  const m = useMessages();
  const a = m.accountAnalytics;
  const locale = useIntlLocale();
  const copyOf = useExerciseCopyLookup();
  const [exercise, setExercise] = useState<ExerciseId | "">("");
  const [level, setLevel] = useState<DifficultyLevel | "">("");
  const [configKey, setConfigKey] = useState("");
  const [page, setPage] = useState(1);

  const groups = useServerData<{ groups: ConfigGroup[] }>(exercise ? `analytics/exercises/${exercise}/` : null);
  const history = useServerData<Page<HistoryItem>>(historyPath({ exercise: exercise || undefined, level: level || undefined, configKey: configKey || undefined, page, pageSize: PAGE_SIZE }));
  const groupList = useMemo(() => (groups.status === "ready" ? groups.data.groups : []), [groups]);
  // The trend follows the chosen configuration, or the one with the most results for this exercise.
  const trendGroup = useMemo(() => {
    const pool = groupList.filter((g) => !level || g.level === level);
    return pool.find((g) => g.configKey === configKey) ?? [...pool].sort((x, y) => y.count - x.count)[0];
  }, [groupList, configKey, level]);
  const trend = useServerData<Trend>(trendGroup ? `analytics/trend/?config_key=${encodeURIComponent(trendGroup.configKey)}&task_version=${trendGroup.taskVersion}` : null);

  const reset = (fn: () => void) => {
    fn();
    setPage(1);
  };
  const select = "h-10 rounded-[10px] border border-line-strong bg-surface px-3 text-sm";

  return (
    <div className="flex flex-col gap-5">
      <SectionTitle id="acc-history">{a.historyTitle}</SectionTitle>
      <div className="flex flex-wrap gap-3" role="group" aria-label={a.historyTitle}>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          {a.filters.exercise}
          <select
            data-testid="filter-exercise"
            className={select}
            value={exercise}
            onChange={(e) =>
              reset(() => {
                setExercise(e.target.value as ExerciseId | "");
                setConfigKey("");
              })
            }
          >
            <option value="">{a.filters.all}</option>
            {EXERCISE_META.map((ex) => (
              <option key={ex.id} value={ex.id}>
                {copyOf(ex.id).title}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-xs text-ink-muted">
          {a.filters.level}
          <select data-testid="filter-level" className={select} value={level} onChange={(e) => reset(() => { setLevel(e.target.value as DifficultyLevel | ""); setConfigKey(""); })}>
            <option value="">{a.filters.allLevels}</option>
            {LEVELS.map((l) => (
              <option key={l} value={l}>
                {m.training.levels[l]}
              </option>
            ))}
          </select>
        </label>
        {exercise ? (
          <label className="flex flex-col gap-1 text-xs text-ink-muted">
            {a.filters.config}
            <select data-testid="filter-config" className={select} value={configKey} onChange={(e) => reset(() => setConfigKey(e.target.value))}>
              <option value="">{a.filters.allConfigs}</option>
              {groupList
                .filter((g) => !level || g.level === level)
                .map((g) => (
                  <option key={`${g.configKey}#${g.taskVersion}`} value={g.configKey}>
                    {configLabel(m, copyOf(exercise), g.configKey)} · {a.version(g.taskVersion)} ({g.count})
                  </option>
                ))}
            </select>
          </label>
        ) : null}
      </div>

      <Status data={history}>
        {(h) =>
          h.count === 0 ? (
            <p className="text-sm text-ink-muted">{a.historyEmpty}</p>
          ) : (
            <div className="flex flex-col gap-3">
              <div className="overflow-x-auto rounded-[12px] border border-line">
                <table data-testid="history-table" className="w-full text-sm">
                  <thead className="bg-surface text-left text-ink-muted">
                    <tr>
                      {[a.historyCols.date, a.historyCols.exercise, a.historyCols.config, a.historyCols.result, a.historyCols.accuracy, a.historyCols.rt, a.historyCols.status].map((c) => (
                        <th key={c} className="whitespace-nowrap px-3 py-2 font-medium">
                          {c}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {h.results.map((r) => {
                      const copy = copyOf(r.exerciseId);
                      return (
                        <tr key={r.id} data-result-id={r.id}>
                          <td className="tnum whitespace-nowrap px-3 py-2">{new Date(r.completedAt).toLocaleString(locale, { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</td>
                          <td className="px-3 py-2 font-medium">{copy.title}</td>
                          <td className="px-3 py-2 text-ink-muted">{configLabel(m, copy, r.configKey)}</td>
                          <td className="tnum whitespace-nowrap px-3 py-2">{formatMetric(m, copy.metrics[r.primaryMetric], r.metrics[r.primaryMetric])}</td>
                          <td className="tnum px-3 py-2">{Math.round(r.accuracy * 100)} %</td>
                          <td className="tnum whitespace-nowrap px-3 py-2">{r.medianRtMs ? `${r.medianRtMs} ms` : "–"}</td>
                          <td className="px-3 py-2">
                            <VerificationBadge state={verificationState(r.validation, null, true) ?? "unverified"} />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="text-ink-muted">{a.page(page, Math.max(1, Math.ceil(h.count / PAGE_SIZE)))}</span>
                <div className="flex gap-2">
                  <Button size="sm" variant="secondary" disabled={!h.previous} onClick={() => setPage((p) => p - 1)}>
                    {a.prev}
                  </Button>
                  <Button size="sm" variant="secondary" disabled={!h.next} onClick={() => setPage((p) => p + 1)}>
                    {a.next}
                  </Button>
                </div>
              </div>
            </div>
          )
        }
      </Status>

      <div className="flex flex-col gap-3 border-t border-line pt-5" data-testid="trend">
        <h3 className="font-semibold">{a.trendTitle}</h3>
        {!exercise ? (
          <p className="text-sm text-ink-muted">{a.trendPick}</p>
        ) : !trendGroup ? (
          <p className="text-sm text-ink-muted">{a.historyEmpty}</p>
        ) : (
          <Status data={trend}>{(t) => <TrendView exercise={exercise} trend={t} />}</Status>
        )}
      </div>
    </div>
  );
}

function TrendView({ exercise, trend: t }: { exercise: ExerciseId; trend: Trend }) {
  const m = useMessages();
  const a = m.accountAnalytics;
  const locale = useIntlLocale();
  const copy = useExerciseCopyLookup()(exercise);
  const mc = t.primaryMetric ? copy.metrics[t.primaryMetric] : undefined;
  const scale = mc?.unit === "pct" ? 100 : 1;
  const label = configLabel(m, copy, t.configKey);
  const [latest, previous] = [t.points.at(-1), t.points.at(-2)];
  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-ink-muted">
        {copy.title}: {label} · {a.version(t.taskVersion)}
        {mc?.better ? ` · ${mc.label} (${mc.better === "lower" ? m.insights.lowerBetter : m.insights.higherBetter})` : mc ? ` · ${mc.label}` : ""}
      </p>
      {!t.comparable ? (
        <p data-testid="trend-needs-two" className="rounded-[var(--radius-lg)] border border-dashed border-line-strong p-4 text-sm text-ink-muted">
          {a.trendNeedsTwo(t.count, t.minimumForTrend)}
        </p>
      ) : (
        <>
          <ExerciseTrend
            data={t.points.map((p) => ({
              id: p.id,
              tick: new Date(p.completedAt).toLocaleDateString(locale, { day: "numeric", month: "numeric" }),
              score: Math.round((p.value ?? 0) * scale * 10) / 10,
              demo: false,
            }))}
            label={`${copy.title}: ${mc?.label ?? t.primaryMetric}`}
            unit={mc?.unit === "pct" ? "%" : mc?.unit === "ms" || mc?.unit === "msPerItem" ? "ms" : ""}
            height={160}
            domain={honestDomain(t.points.map((p) => (p.value ?? 0) * scale), mc?.unit)}
          />
          <dl className="grid grid-cols-2 gap-3 text-sm md:max-w-md">
            {[
              [a.trendLatest, latest],
              [a.trendPrevious, previous],
            ].map(([title, p]) =>
              p && typeof p === "object" ? (
                <div key={String(title)} className="rounded-[12px] border border-line p-3">
                  <dt className="text-xs text-ink-muted">{String(title)}</dt>
                  <dd className="tnum font-semibold">{formatMetric(m, mc, p.value ?? undefined)}</dd>
                  <dd className="tnum text-xs text-ink-muted">
                    {Math.round(p.accuracy * 100)} % · {p.medianRtMs ? `${p.medianRtMs} ms` : "–"}
                  </dd>
                </div>
              ) : null,
            )}
          </dl>
        </>
      )}
    </div>
  );
}

function TriggerBars({ data }: { data: DistractionPatterns }) {
  const m = useMessages();
  const max = Math.max(1, ...data.byTrigger.map((t) => t.count));
  const internal = data.byTrigger.filter((t) => t.origin === "internal").reduce((n, t) => n + t.count, 0);
  const pct = (x: number) => Math.round((x / Math.max(1, data.total)) * 100);
  return (
    <div className="flex flex-col gap-3" data-testid="server-triggers">
      <h3 className="text-sm font-semibold">{m.accountAnalytics.triggersTitle}</h3>
      <ul className="flex flex-col gap-2.5">
        {data.byTrigger.map((t) => (
          <li key={t.trigger} className="grid grid-cols-[minmax(0,10rem)_1fr_2.5rem] items-center gap-3 text-sm">
            <span className="truncate">{m.triggers[t.trigger as keyof typeof m.triggers] ?? t.trigger}</span>
            <span className="flex h-3" aria-hidden>
              <span className="rounded-[3px] bg-reed" style={{ width: `${(t.count / max) * 100}%` }} />
            </span>
            <span className="tnum text-right text-ink-muted">{t.count}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-muted">{m.insights.originSplit(pct(internal), 100 - pct(internal))}</p>
    </div>
  );
}

function TimingSection() {
  const m = useMessages();
  const a = m.accountAnalytics;
  const data = useServerData<DistractionPatterns>(`analytics/distractions/?days=30&tz=${tzParam()}`);
  return (
    <div className="flex flex-col gap-4">
      <SectionTitle id="acc-timing">{a.timingTitle}</SectionTitle>
      <p className="text-sm text-ink-muted">{a.timingLead}</p>
      <Status data={data} skeleton="h-28">
        {(d) =>
          d.total === 0 ? (
            <p className="text-sm text-ink-muted">{a.timingEmpty}</p>
          ) : (
            <>
              <TriggerBars data={d} />
              <h3 className="text-sm font-semibold">{a.hoursTitle}</h3>
              <HourBlocks
                label={a.timingChart}
                blocks={Array.from({ length: 8 }, (_, i) => ({
                  start: i * 3,
                  mine: d.byHour.filter((h) => h.hour >= i * 3 && h.hour < i * 3 + 3).reduce((s, h) => s + h.count, 0),
                  demo: 0,
                }))}
              />
              {d.urges.total ? <p className="text-sm text-ink-muted">{a.urgesLine(d.urges.resisted, d.urges.gaveIn)}</p> : null}
            </>
          )
        }
      </Status>
    </div>
  );
}
