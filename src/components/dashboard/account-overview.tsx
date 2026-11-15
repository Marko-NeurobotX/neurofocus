"use client";

import { type Overview, tzParam, useServerData } from "@/data/analytics";
import { useMessages, useSyncState } from "@/data/hooks";
import { Skeleton } from "@/components/ui/misc";

/**
 * Totals computed by the server from the account's stored records (not from this
 * device's copy): completed exercises, active days, streak, focus time,
 * completed programmes and resisted urges. Counts only — no composite score.
 */
export function AccountOverview() {
  const m = useMessages();
  const a = m.accountAnalytics;
  const sync = useSyncState();
  const data = useServerData<Overview>(`analytics/overview/?tz=${tzParam()}`);
  if (data.status !== "ready") {
    // While loading show a placeholder; on error the device-level figures below still apply.
    return data.status === "loading" ? <Skeleton className="h-24 w-full" /> : null;
  }
  const o = data.data;
  const tiles: [number, string][] = [
    [o.summary.exerciseResults, a.tiles.exercises],
    [o.summary.activeDaysLast7, a.tiles.activeDays],
    [o.summary.currentStreakDays, a.tiles.streak],
    [Math.round(o.summary.focusedMinutes), a.tiles.focus],
    [o.programs.programs.reduce((n, p) => n + p.completed, 0), a.tiles.programs],
    [o.balance.urges.resisted, a.tiles.resisted],
  ];
  return (
    <section data-testid="account-overview" aria-labelledby="acc-overview" className="flex flex-col gap-3 rounded-[var(--radius-xl)] border border-line bg-surface p-5 md:p-6">
      <h3 id="acc-overview" className="font-bold">
        {a.overviewTitle}
      </h3>
      <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map(([value, label]) => (
          <div key={label} className="flex flex-col gap-0.5">
            <dd className="tnum font-display text-[1.6rem] font-bold leading-none">{value}</dd>
            <dt className="text-sm text-ink-muted">{label}</dt>
          </div>
        ))}
      </dl>
      {sync?.pending ? <p className="text-xs text-ink-muted">{a.pending(sync.pending)}</p> : null}
    </section>
  );
}
