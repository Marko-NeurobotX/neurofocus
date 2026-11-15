"use client";

import { ArrowRight, Download, Info } from "lucide-react";
import { ExerciseTrend } from "@/components/charts/lazy";
import { Button, ButtonLink } from "@/components/ui/button";
import {
  CATEGORY_CLASSES,
  CategoryChip,
  CategoryEmblem,
} from "@/components/training/category";
import { Metric } from "@/components/ui/misc";
import { VerificationBadge, VerificationNote, verificationState } from "@/components/training/verification-badge";
import { inAccount } from "@/data/auth";
import { useAuth, useExerciseCopy, useIntlLocale, useMessages, usePendingState } from "@/data/hooks";
import { nextStepIndex } from "@/data/program-actions";
import { exerciseHref, getExerciseMeta } from "@/domain/exercises";
import type { ExerciseId, ExerciseResult, ProgramRun, ResultValidation } from "@/domain/types";
import { downloadText } from "@/lib/download";
import { cn } from "@/lib/utils";
import { compare, formatMetric, honestDomain } from "./format";
import { ReferenceList } from "./references";

/** Metrics shown as a by-condition comparison rather than in the detail grid. */
const CONDITION_METRICS: Partial<Record<ExerciseId, string[]>> = {
  stroop: ["rtCongruent", "rtNeutral", "rtIncongruent"],
  flanker: ["rtCongruent", "rtNeutral", "rtIncongruent"],
  "task-switching": ["rtRepeat", "rtSwitch"],
  "visual-search": ["rtPresent", "rtAbsent"],
  "sustained-attention": ["rtQ1", "rtQ2", "rtQ3", "rtQ4"],
};

/** Fixed order and colours for outcome bars: successes, then errors, then non-responses. Labels carry the meaning too. */
const OUTCOME_ORDER = [
  "correct",
  "hit",
  "correct-rejection",
  "incorrect",
  "false-alarm",
  "miss",
  "timeout",
] as const;
const OUTCOME_CLASS: Record<(typeof OUTCOME_ORDER)[number], string> = {
  correct: "bg-cat-speed",
  hit: "bg-cat-speed",
  "correct-rejection": "bg-accent",
  incorrect: "bg-cat-control",
  "false-alarm": "bg-cat-control",
  miss: "bg-cat-attention",
  timeout: "bg-cat-attention",
};

export function ResultView({
  result,
  previous,
  onAgain,
  onSettings,
  programRun,
  saveState = "saved",
  onRetrySave,
  verification,
}: {
  result: ExerciseResult;
  previous: ExerciseResult[];
  onAgain: () => void;
  onSettings: () => void;
  programRun: ProgramRun | null;
  saveState?: "saving" | "saved" | "queued" | "failed";
  onRetrySave?: () => void;
  /** The server's technical scoring check, once the result is on the account. */
  verification?: ResultValidation;
}) {
  const m = useMessages();
  const locale = useIntlLocale();
  const copy = useExerciseCopy(result.exerciseId);
  const meta = getExerciseMeta(result.exerciseId);
  const pm = result.primaryMetric;
  const pmCopy = copy.metrics[pm];
  const value = result.metrics[pm] ?? 0;
  const cmp = compare(
    value,
    previous
      .map((r) => r.metrics[pm])
      .filter((v): v is number => v !== undefined),
    pmCopy?.better,
  );
  const condKeys = (CONDITION_METRICS[result.exerciseId] ?? []).filter(
    (k) => result.metrics[k],
  );
  const condMax = Math.max(1, ...condKeys.map((k) => result.metrics[k]));
  const positions = Object.keys(result.metrics)
    .filter((k) => /^pos\d+$/.test(k))
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)));
  const detailKeys = Object.keys(result.metrics).filter(
    (k) => k !== pm && copy.metrics[k] && !condKeys.includes(k),
  );
  const levels = result.trials
    .map((t) => t.level)
    .filter((l): l is number => l !== undefined);
  const adaptive =
    result.difficulty.level === "adaptive" && new Set(levels).size > 1;
  const series = [...previous, result].slice(-12);
  const k = CATEGORY_CLASSES[meta.category];
  const scoredTrials = result.trials.filter((t) => t.scored !== false);
  const outcomeCounts = OUTCOME_ORDER.map(
    (o) => [o, scoredTrials.filter((t) => t.outcome === o).length] as const,
  ).filter(([, n]) => n > 0);
  // A queued result shows "waiting" for exactly as long as it is in the outbox (also after a reload);
  // the label disappears when the server confirmed it.
  const pending = usePendingState(result.id);
  const queuedState = saveState === "failed" ? null : pending;
  const signedIn = inAccount(useAuth().status);
  const vState = saveState === "saving" || saveState === "failed" ? null : verificationState(verification, pending, signedIn);
  const nextStep = programRun ? nextStepIndex(programRun) : -1;
  const next = programRun && nextStep > -1 ? programRun.steps[nextStep] : null;

  const configLabel = [
    m.training.levels[result.difficulty.level],
    result.variant ? copy.variants?.[result.variant]?.label : null,
    result.difficulty.params.deadlineMs ? copy.options?.timed?.label : null,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="flex max-w-3xl flex-col gap-10 animate-in">
      {saveState === "failed" ? (
        <div
          role="alert"
          className="flex flex-col gap-3 rounded-[var(--radius-lg)] border border-danger/40 bg-danger-soft/50 p-4"
        >
          <p className="font-medium">{m.persistence.resultNotSaved}</p>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={onRetrySave}>
              {m.persistence.resultSaveAgain}
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                downloadText(
                  `neurofocus-${result.exerciseId}-${result.completedAt.slice(0, 10)}.json`,
                  JSON.stringify(result, null, 2),
                  "application/json",
                )
              }
            >
              <Download aria-hidden />
              {m.persistence.resultDownload}
            </Button>
          </div>
        </div>
      ) : queuedState ? (
        <p
          role="status"
          data-sync-state={queuedState}
          className={cn(
            "rounded-[var(--radius-lg)] border p-4 text-sm font-medium",
            queuedState === "failed" ? "border-danger/40 bg-danger-soft/50" : "border-line-strong bg-surface",
          )}
        >
          {queuedState === "failed" ? m.sync.failedBody : queuedState === "syncing" ? m.sync.syncing(1) : m.persistence.resultQueued}
        </p>
      ) : (
        <p className="sr-only" role="status">
          {saveState === "saving" ? m.persistence.saving : m.persistence.resultSaved}
        </p>
      )}
      {vState ? (
        <div className="-mt-4 flex flex-col gap-2" data-testid="result-verification">
          <VerificationBadge state={vState} className="w-fit" />
          <VerificationNote state={vState} />
        </div>
      ) : null}
      <header
        className={cn(
          "relative flex flex-col gap-6 overflow-hidden rounded-[var(--radius-xl)] p-5 md:p-7",
          k.soft,
        )}
      >
        <span aria-hidden className="lab-grid absolute inset-0 opacity-50" />
        <div className="relative flex items-start justify-between gap-4">
          <div className="flex flex-col gap-3">
            <CategoryChip
              category={meta.category}
              label={`${copy.title}, ${configLabel}`}
              className="w-fit bg-surface/80"
            />
            <p className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
              <span className="tnum font-display text-[3.4rem] font-extrabold leading-none tracking-[-0.03em]">
                {formatMetric(m, pmCopy, value)}
              </span>
              <span className="font-semibold text-ink-muted">
                {pmCopy?.label}
              </span>
            </p>
            {pmCopy?.help ? (
              <p className="text-sm text-ink-muted">{pmCopy.help}</p>
            ) : null}
            <p
              className={cn(
                "flex items-center gap-1.5 font-medium",
                cmp?.verdict === "better"
                  ? "text-success"
                  : cmp?.verdict === "worse"
                    ? "text-danger"
                    : "text-ink-muted",
              )}
              role="status"
            >
              {cmp
                ? m.training.result.vsMedian(
                    `${m.training.result[cmp.verdict]} (${formatMetric(m, pmCopy, cmp.median)})`,
                    previous.length,
                  )
                : m.training.result.firstOnConfig}
            </p>
          </div>
          <CategoryEmblem
            category={meta.category}
            className="hidden size-16 md:block"
          />
        </div>
        <dl className="relative grid grid-cols-3 gap-3 rounded-[var(--radius-lg)] bg-surface/85 p-4">
          {[
            [
              m.training.result.summary.accuracy,
              m.training.units.pct(result.accuracy),
            ],
            [
              m.training.result.summary.rt,
              result.medianRtMs ? m.training.units.ms(result.medianRtMs) : "–",
            ],
            [
              m.training.result.summary.trials,
              String(scoredTrials.length || "–"),
            ],
          ].map(([label, v]) => (
            <div key={label} className="flex flex-col gap-0.5">
              <dd className="tnum font-display text-xl font-bold md:text-2xl">
                {v}
              </dd>
              <dt className="text-xs text-ink-muted md:text-sm">{label}</dt>
            </div>
          ))}
        </dl>
      </header>

      <section aria-labelledby="meaning" className="flex flex-col gap-3">
        <h2 id="meaning" className="text-lg font-semibold">
          {m.training.result.whatItMeans}
        </h2>
        <ul className="flex flex-col gap-2 leading-relaxed">
          {copy.interpret(result.metrics).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </section>

      {outcomeCounts.length ? (
        <section aria-labelledby="outc" className="flex flex-col gap-3">
          <h2 id="outc" className="text-lg font-semibold">
            {m.training.result.outcomesTitle}
          </h2>
          <div
            className="flex h-4 w-full gap-[2px] overflow-hidden rounded-full"
            aria-hidden
          >
            {outcomeCounts.map(([o, n]) => (
              <span
                key={o}
                className={OUTCOME_CLASS[o]}
                style={{ width: `${(n / scoredTrials.length) * 100}%` }}
              />
            ))}
          </div>
          <ul className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
            {outcomeCounts.map(([o, n]) => (
              <li key={o} className="flex items-center gap-2">
                <span
                  aria-hidden
                  className={cn("size-3 rounded-[3px]", OUTCOME_CLASS[o])}
                />
                {m.training.result.outcomes[o]}
                <span className="tnum font-semibold">{n}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {condKeys.length ? (
        <section aria-labelledby="cond" className="flex flex-col gap-3">
          <h2 id="cond" className="text-lg font-semibold">
            {m.training.result.byCondition}
          </h2>
          <ul className="flex flex-col gap-2.5">
            {condKeys.map((k) => (
              <li
                key={k}
                className="grid grid-cols-[minmax(0,11rem)_1fr_4.5rem] items-center gap-3 text-sm"
              >
                <span className="truncate">{copy.metrics[k]?.label}</span>
                <span
                  className="h-3 rounded-r-[4px] bg-chart-mine"
                  style={{ width: `${(result.metrics[k] / condMax) * 100}%` }}
                  aria-hidden
                />
                <span className="tnum text-right text-ink-muted">
                  {m.training.units.ms(result.metrics[k])}
                </span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {positions.length > 1 ? (
        <section aria-labelledby="pos" className="flex flex-col gap-3">
          <h2 id="pos" className="text-lg font-semibold">
            {copy.metrics.itemAccuracy?.label}
          </h2>
          <div
            className="flex h-28 items-end gap-1.5"
            role="img"
            aria-label={positions
              .map(
                (p) => `${p.slice(3)}: ${Math.round(result.metrics[p] * 100)}%`,
              )
              .join(", ")}
          >
            {positions.map((p) => (
              <div key={p} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t-[4px] bg-cat-memory"
                  style={{ height: `${Math.max(2, result.metrics[p] * 96)}px` }}
                />
                <span className="tnum text-[0.6875rem] text-ink-muted">
                  {p.slice(3)}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {adaptive ? (
        <section aria-labelledby="track" className="flex flex-col gap-3">
          <h2 id="track" className="text-lg font-semibold">
            {m.training.result.adaptiveTrack}
          </h2>
          <div
            className="flex h-16 items-end gap-px"
            role="img"
            aria-label={levels.join(", ")}
          >
            {levels.map((l, i) => (
              <span
                key={i}
                className="flex-1 rounded-t-[2px] bg-accent/70"
                style={{ height: `${(l / Math.max(...levels)) * 100}%` }}
              />
            ))}
          </div>
          {copy.adaptiveRule ? (
            <p className="text-sm text-ink-muted">{copy.adaptiveRule}</p>
          ) : null}
        </section>
      ) : null}

      <section aria-labelledby="det" className="flex flex-col gap-4">
        <h2 id="det" className="text-lg font-semibold">
          {m.training.result.details}
        </h2>
        <dl className="grid grid-cols-2 gap-x-6 gap-y-6 border-y border-line py-6 md:grid-cols-3">
          {detailKeys.map((k) => (
            <Metric
              key={k}
              value={formatMetric(m, copy.metrics[k], result.metrics[k])}
              label={copy.metrics[k]!.label}
              className="[&>span:first-child]:text-[1.375rem]"
            />
          ))}
        </dl>
      </section>

      <section aria-labelledby="hist" className="flex flex-col gap-3">
        <h2 id="hist" className="text-lg font-semibold">
          {m.training.result.history}
        </h2>
        <p className="text-sm text-ink-muted">
          {m.training.result.historyHint}
        </p>
        {series.length >= 2 ? (
          <>
            <ExerciseTrend
              data={series.map((r) => ({
                id: r.id,
                tick: new Date(r.completedAt).toLocaleDateString(locale, {
                  day: "numeric",
                  month: "numeric",
                }),
                score:
                  Math.round(
                    (r.metrics[pm] ?? 0) *
                      (pmCopy?.unit === "pct" ? 100 : 1) *
                      10,
                  ) / 10,
                demo: r.source === "demo",
              }))}
              label={`${copy.title}: ${pmCopy?.label}`}
              unit={
                pmCopy?.unit === "pct" ? "%" : pmCopy?.unit === "ms" ? "ms" : ""
              }
              height={170}
              domain={honestDomain(
                series.map(
                  (r) =>
                    (r.metrics[pm] ?? 0) * (pmCopy?.unit === "pct" ? 100 : 1),
                ),
                pmCopy?.unit,
              )}
            />
            <p className="text-xs text-ink-muted">
              {m.training.result.chartZero}
            </p>
          </>
        ) : (
          <p className="text-sm text-ink-muted">
            {m.training.result.firstOnConfig}
          </p>
        )}
      </section>

      <div className="flex flex-col gap-2 text-sm text-ink-muted">
        {result.interruptions ? (
          <p>{m.training.result.interruptions(result.interruptions)}</p>
        ) : null}
        {result.medianRtMs ? (
          <p className="flex gap-2">
            <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
            {m.training.result.timing}
          </p>
        ) : null}
        <p>{m.training.result.notClinical}</p>
      </div>

      <div className="flex flex-wrap gap-3">
        {next ? (
          <ButtonLink
            size="lg"
            href={
              next.kind === "focus" ? "/focus" : exerciseHref(next.exerciseId)
            }
          >
            {m.training.result.nextStep}
            <ArrowRight aria-hidden />
          </ButtonLink>
        ) : programRun?.completedAt ? (
          <ButtonLink size="lg" href="/training#programs">
            {m.training.result.programDone}
          </ButtonLink>
        ) : null}
        <Button
          size="lg"
          variant={next ? "secondary" : "primary"}
          onClick={onAgain}
        >
          {m.training.result.again}
        </Button>
        <Button size="lg" variant="ghost" onClick={onSettings}>
          {m.training.result.changeSettings}
        </Button>
      </div>

      <section
        aria-labelledby="refs"
        className="flex flex-col gap-3 border-t border-line pt-6"
      >
        <h2 id="refs" className="font-semibold">
          {m.training.result.references}
        </h2>
        <ReferenceList ids={meta.references} m={m} />
      </section>
    </div>
  );
}
