"use client";

import { Shapes, Scale, Timer } from "lucide-react";
import { DemoTag } from "@/components/ui/misc";
import { useIntlLocale, useMessages, type Records } from "@/data/hooks";
import { formatMetric } from "@/components/training/journey/format";
import { getExerciseCopy } from "@/i18n";
import { addDays, dayKey } from "@/lib/dates";

interface Item {
  id: string;
  at: string;
  demo: boolean;
  icon: typeof Timer;
  title: string;
  meta: string;
}

export function RecentActivity({ records, limit = 6 }: { records: Records; limit?: number }) {
  const m = useMessages();
  const locale = useIntlLocale();
  const items: Item[] = [
    ...records.sessions.slice(0, limit).map((s) => ({
      id: s.id,
      at: s.startedAt,
      demo: s.source === "demo",
      icon: Timer,
      title: m.dashboard.recentSession(s.goal),
      meta: m.insights.sessionMeta(Math.round(s.focusedSeconds / 60), s.plannedMinutes),
    })),
    ...records.exerciseResults.slice(0, limit).map((r) => ({
      id: r.id,
      at: r.completedAt,
      demo: r.source === "demo",
      icon: Shapes,
      title: getExerciseCopy(locale === "en-GB" ? "en" : "me", r.exerciseId).title,
      meta: `${m.training.levels[r.difficulty.level]}, ${getExerciseCopy("me", r.exerciseId).metrics[r.primaryMetric]?.label ?? ""}: ${formatMetric(m, getExerciseCopy("me", r.exerciseId).metrics[r.primaryMetric], r.metrics[r.primaryMetric])}`,
    })),
    ...records.distractions
      .filter((d) => d.kind === "urge")
      .slice(0, limit)
      .map((d) => ({
        id: d.id,
        at: d.at,
        demo: d.source === "demo",
        icon: Scale,
        title: m.dashboard.recentUrge(m.triggers[d.trigger]),
        meta: d.outcome ? m.balance.outcomes[d.outcome] : "",
      })),
  ]
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);

  if (items.length === 0) return <p className="text-ink-muted">{m.dashboard.recentEmpty}</p>;

  const today = dayKey(new Date());
  const yesterday = dayKey(addDays(new Date(), -1));
  const when = (iso: string) => {
    const k = dayKey(iso);
    const time = new Date(iso).toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
    if (k === today) return `${m.common.today}, ${time}`;
    if (k === yesterday) return `${m.common.yesterday}, ${time}`;
    return new Date(iso).toLocaleDateString(locale, { day: "numeric", month: "short" });
  };

  return (
    <ul className="flex flex-col divide-y divide-line">
      {items.map((it) => {
        const Icon = it.icon;
        return (
          <li key={it.id} className="flex items-start gap-3 py-3.5">
            <Icon className="mt-0.5 size-4 shrink-0 text-ink-muted" strokeWidth={1.75} aria-hidden />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
              <div className="flex items-center gap-2">
                <span className="truncate font-medium">{it.title}</span>
                {it.demo ? <DemoTag label={m.common.demo} /> : null}
              </div>
              <span className="tnum text-sm text-ink-muted">
                {when(it.at)}
                {it.meta ? `, ${it.meta}` : ""}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
