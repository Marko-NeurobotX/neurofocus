"use client";

import { useState } from "react";
import { AttentionLine } from "@/components/attention/attention-line";
import { Button, ButtonLink } from "@/components/ui/button";
import { Metric } from "@/components/ui/misc";
import { Segmented } from "@/components/ui/segmented";
import { useMessages, usePendingState } from "@/data/hooks";
import { focusActions } from "@/data/focus-actions";
import type { FocusRating, FocusSession, TriggerId } from "@/domain/types";
import { elapsedMs, endTime, longestStretchSeconds, plannedMs, type ActiveFocus } from "@/lib/focus/timer";

function topTrigger(triggers: TriggerId[]) {
  const counts = new Map<TriggerId, number>();
  for (const t of triggers) counts.set(t, (counts.get(t) ?? 0) + 1);
  const [first, second] = [...counts.entries()].sort((a, b) => b[1] - a[1]);
  // Only name a "most common" reason when it actually repeats and leads.
  if (!first || first[1] < 2 || (second && second[1] === first[1])) return undefined;
  return first[0];
}

export function FocusSummary({
  active,
  now,
  onSaved,
}: {
  active: ActiveFocus;
  now: number;
  onSaved: (s: FocusSession, status: "saved" | "queued") => void;
}) {
  const m = useMessages();
  const [rating, setRating] = useState<FocusRating | "">("");
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);
  const end = endTime(active, now);
  const focusedSeconds = Math.round(elapsedMs(active, end) / 1000);
  const planned = plannedMs(active) / 1000;
  const offsets = active.interruptions.map((i) => i.offsetSeconds);
  const early = focusedSeconds < planned;
  const tooShort = focusedSeconds < 60;
  const top = topTrigger(active.interruptions.map((i) => i.trigger));

  return (
    <div className="flex max-w-3xl flex-col gap-10 animate-in">
      <div className="flex flex-col gap-2">
        <h1 className="text-[1.75rem] font-semibold md:text-[2.25rem]">
          {early ? m.focus.summary.titleEarly : m.focus.summary.titleDone}
        </h1>
        <p className="text-lg text-ink-muted">{active.goal || m.focus.noGoal}</p>
      </div>

      <dl className="grid grid-cols-2 gap-x-6 gap-y-8 border-y border-line py-8 md:grid-cols-4">
        <Metric value={m.common.minutes(Math.round(focusedSeconds / 60))} label={m.focus.summary.focused} />
        <Metric value={m.common.minutes(active.plannedMinutes)} label={m.focus.summary.planned} />
        <Metric value={active.interruptions.length} label={m.focus.summary.distractions} />
        <Metric
          value={m.common.minutes(Math.floor(longestStretchSeconds(offsets, focusedSeconds) / 60))}
          label={m.focus.summary.longestStretch}
        />
      </dl>

      <section className="flex flex-col gap-3" aria-labelledby="line-title">
        <h2 id="line-title" className="font-semibold">
          {m.focus.summary.lineTitle}
        </h2>
        <AttentionLine
          plannedSeconds={planned}
          focusedSeconds={focusedSeconds}
          offsets={offsets}
          label={`${m.common.minutes(Math.round(focusedSeconds / 60))}, ${m.common.distractions(offsets.length)}`}
          className="my-2"
        />
        <p className="text-sm text-ink-muted">
          {m.focus.summary.lineCaption}
          {top ? ` ${m.focus.summary.topTrigger(m.triggers[top])}.` : ""}
        </p>
      </section>

      {tooShort ? (
        <p className="text-ink-muted" role="status">
          {m.focus.summary.tooShort}
        </p>
      ) : (
        <Segmented<FocusRating | "">
          label={m.focus.summary.ratingLabel}
          value={rating}
          onChange={setRating}
          options={(["hard", "okay", "good"] as const).map((r) => ({ value: r, label: m.focus.summary.ratings[r] }))}
        />
      )}

      {failed ? (
        <p role="alert" className="text-sm text-danger">
          {m.persistence.sessionNotSaved}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button
          size="lg"
          disabled={tooShort || saving}
          aria-busy={saving}
          onClick={async () => {
            setSaving(true);
            setFailed(false);
            const r = await focusActions.save(rating || undefined);
            setSaving(false);
            if (r.ok) onSaved(r.session, r.status);
            else setFailed(true);
          }}
        >
          {saving ? m.persistence.saving : failed ? m.persistence.retry : m.focus.summary.save}
        </Button>
        <Button size="lg" variant="ghost" onClick={focusActions.discard}>
          {m.focus.summary.discard}
        </Button>
      </div>
    </div>
  );
}

export function SavedSummary({ session, onAgain }: { session: FocusSession; onAgain: () => void }) {
  const m = useMessages();
  const pending = usePendingState(session.id);
  return (
    <div className="flex max-w-2xl flex-col gap-6 animate-in" role="status">
      <h1 className="text-[1.75rem] font-semibold md:text-[2.25rem]">{m.focus.summary.saved}</h1>
      {pending ? (
        <p data-sync-state={pending} className="rounded-[var(--radius-lg)] border border-line-strong bg-surface p-4 text-sm font-medium">
          {pending === "failed" ? m.sync.failedBody : pending === "syncing" ? m.sync.syncing(1) : m.persistence.sessionQueued}
        </p>
      ) : null}
      <p className="text-lg text-ink-muted">
        {session.goal || m.focus.noGoal}: {m.common.minutesLong(Math.round(session.focusedSeconds / 60))}.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button size="lg" onClick={onAgain}>
          {m.focus.summary.again}
        </Button>
        <ButtonLink size="lg" variant="secondary" href="/insights">
          {m.focus.summary.toInsights}
        </ButtonLink>
      </div>
    </div>
  );
}
