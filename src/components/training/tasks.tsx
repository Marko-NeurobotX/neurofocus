"use client";

import { ArrowLeft, ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { Shape, type ShapeKind } from "@/components/training/stimuli/shape";
import { useExerciseCopy } from "@/data/hooks";
import type { ExerciseId, InputSource } from "@/domain/types";
import { inputOf } from "@/lib/result-context";
import type { Trial } from "@/lib/exercises/engine";
import type { FlankerStimulus } from "@/lib/exercises/flanker";
import type { GngStimulus } from "@/lib/exercises/go-no-go";
import type { NBackStimulus } from "@/lib/exercises/n-back";
import type { PrCell, PrStimulus } from "@/lib/exercises/pattern-recognition";
import { REFERENCE_SHAPES, type RsStimulus } from "@/lib/exercises/rule-shift";
import { STROOP_COLORS, type StroopStimulus } from "@/lib/exercises/stroop";
import type { SartStimulus } from "@/lib/exercises/sustained-attention";
import type { SmStimulus } from "@/lib/exercises/symbol-matching";
import type { TsStimulus } from "@/lib/exercises/task-switching";
import type { SearchStimulus } from "@/lib/exercises/visual-search";
import { cn } from "@/lib/utils";
import type { StimulusPhase, TaskAdapter } from "./engine/trial-runner";

/* ---------- shared pads ---------- */

type Respond = (k: string, input?: InputSource) => void;

/** Pointer-down for timing accuracy; keyboard activation (detail 0) still works. Records the input device. */
function press(respond: Respond, key: string) {
  return {
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      respond(key, inputOf(e));
    },
    onClick: (e: React.MouseEvent) => {
      if (e.detail === 0) respond(key, "keyboard");
    },
  };
}

function ChoicePad({
  options,
  respond,
  disabled,
  cols = 2,
}: {
  options: { key: string; label: ReactNode; hint?: string }[];
  respond: Respond;
  disabled: boolean;
  cols?: number;
}) {
  return (
    <div className="mx-auto grid w-full max-w-lg gap-2.5" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <button
          key={o.key}
          type="button"
          {...press(respond, o.key)}
          aria-disabled={disabled}
          className={cn(
            "flex h-16 items-center justify-center gap-3 rounded-[14px] border border-line bg-surface px-3 font-medium transition-[background-color,border-color,transform] duration-100 select-none active:scale-[0.98]",
            disabled ? "opacity-60" : "hover:border-line-strong",
          )}
        >
          {o.label}
          {o.hint ? <kbd className="tnum hidden rounded-md border border-line px-1.5 text-xs text-ink-muted md:inline">{o.hint}</kbd> : null}
        </button>
      ))}
    </div>
  );
}

function GoPad({ label, respond, disabled, hint }: { label: string; respond: Respond; disabled: boolean; hint: string }) {
  return (
    <button
      type="button"
      {...press(respond, "go")}
      aria-disabled={disabled}
      className="mx-auto flex h-20 w-full max-w-md flex-col items-center justify-center rounded-[18px] border border-line-strong bg-surface font-semibold select-none active:scale-[0.98] active:bg-surface-2"
    >
      {label}
      <span className="text-xs font-normal text-ink-muted">{hint}</span>
    </button>
  );
}

const SPACE = { " ": "go", Enter: "go" };

/* ---------- Stroop ---------- */

const STROOP_INK: Record<string, string> = {
  red: "var(--stroop-red)",
  blue: "var(--stroop-blue)",
  green: "var(--stroop-green)",
  yellow: "var(--stroop-yellow)",
  orange: "var(--stroop-orange)",
  purple: "var(--stroop-purple)",
};
const STROOP_WORDS: Record<string, string> = {
  red: "CRVENA", blue: "PLAVA", green: "ZELENA", yellow: "ŽUTA", orange: "NARANDŽASTA", purple: "LJUBIČASTA",
};

function StroopStim({ trial }: { trial: Trial }) {
  const s = trial.stimulus as StroopStimulus;
  return (
    <span className="text-[2.6rem] font-bold tracking-tight md:text-[4rem]" style={{ color: STROOP_INK[s.ink] }}>
      {s.word ? STROOP_WORDS[s.word] : "X".repeat(Math.max(4, s.length))}
    </span>
  );
}

/** Buttons match the active ink set: the trial's level in adaptive mode, else the configured count. */
function makeStroopPad(defaultColors: number) {
  return function StroopPad({ trial, respond, disabled }: { trial: Trial | null; respond: Respond; disabled: boolean }) {
    const copy = useExerciseCopy("stroop");
    const colors = trial?.level ?? defaultColors;
    return (
      <ChoicePad
        cols={colors > 4 ? 3 : 2}
        respond={respond}
        disabled={disabled}
        options={STROOP_COLORS.slice(0, colors).map((c, i) => ({
          key: c,
          hint: String(i + 1),
          label: (
            <>
              <span aria-hidden className="size-5 shrink-0 rounded-full" style={{ background: STROOP_INK[c] }} />
              <span className="flex-1 text-left">{copy.responses?.[c]}</span>
            </>
          ),
        }))}
      />
    );
  };
}

/* ---------- Visual search ---------- */

function SearchStim({ trial, patterns }: { trial: Trial; patterns: boolean }) {
  const s = trial.stimulus as SearchStimulus;
  return (
    <div className="relative aspect-[3/2] w-full max-w-[560px] rounded-[var(--radius-lg)] bg-surface" role="img" aria-label={`${s.setSize}`}>
      {s.items.map((it, i) => (
        <div key={i} className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${6 + it.x * 88}%`, top: `${8 + it.y * 84}%` }}>
          <Shape kind={it.shape} tone={it.tone === 0 ? 0 : 1} patterns={patterns} size="clamp(22px, 5.2vw, 38px)" />
        </div>
      ))}
    </div>
  );
}

function SearchPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("visual-search");
  return (
    <ChoicePad
      respond={respond}
      disabled={disabled}
      options={[
        { key: "absent", label: <><ArrowLeft className="size-4" aria-hidden />{copy.responses?.absent}</>, hint: "F" },
        { key: "present", label: <>{copy.responses?.present}<ArrowRight className="size-4" aria-hidden /></>, hint: "J" },
      ]}
    />
  );
}

/* ---------- Sustained attention ---------- */

function SartStim({ trial, phase }: { trial: Trial; phase: StimulusPhase }) {
  const s = trial.stimulus as SartStimulus;
  if (phase === "masked") return <span aria-hidden className="text-[5rem] leading-none text-[var(--stim-neutral)]">⊗</span>;
  return (
    <span className="tnum font-semibold leading-none" style={{ fontSize: `${5 * s.scale}rem` }}>
      {s.digit}
    </span>
  );
}

function SartPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("sustained-attention");
  return <GoPad label={copy.responses?.go ?? "Go"} respond={respond} disabled={disabled} hint="Razmak" />;
}

/* ---------- Go/No-Go ---------- */

function GngStim({ trial, phase }: { trial: Trial; phase: StimulusPhase }) {
  const s = trial.stimulus as GngStimulus;
  if (phase === "masked") return <span aria-hidden className="text-2xl text-line-strong">+</span>;
  if (s.variant === "letters") {
    return <span className="text-[6rem] font-bold leading-none">{s.kind === "go" ? "P" : "R"}</span>;
  }
  return s.kind === "go" ? (
    <span role="img" aria-label="krug" className="block size-32 rounded-full bg-[var(--stim-cue-b)] md:size-40" />
  ) : (
    <span role="img" aria-label="kvadrat" className="block size-28 rounded-[10px] bg-[var(--stim-neutral)] md:size-36" />
  );
}

function GngPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("go-no-go");
  return <GoPad label={copy.responses?.go ?? "Go"} respond={respond} disabled={disabled} hint="Razmak" />;
}

/* ---------- Flanker ---------- */

function FlankerStim({ trial }: { trial: Trial }) {
  const s = trial.stimulus as FlankerStimulus;
  const mid = Math.floor(s.items / 2);
  const arrow = (dir: "left" | "right") => (dir === "left" ? "←" : "→");
  const flank = s.condition === "neutral" ? "–" : s.condition === "congruent" ? arrow(s.target) : arrow(s.target === "left" ? "right" : "left");
  return (
    <div className="flex items-center font-semibold leading-none" style={{ gap: `${s.spacingEm}em`, fontSize: "clamp(2.2rem, 8vw, 3.5rem)" }} aria-label={arrow(s.target)}>
      {Array.from({ length: s.items }, (_, i) => (
        <span key={i} aria-hidden>
          {i === mid ? arrow(s.target) : flank}
        </span>
      ))}
    </div>
  );
}

function LeftRightPad({ id }: { id: ExerciseId }) {
  return function Pad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
    const copy = useExerciseCopy(id);
    return (
      <ChoicePad
        respond={respond}
        disabled={disabled}
        options={[
          { key: "left", label: <><ArrowLeft className="size-5" aria-hidden />{copy.responses?.left}</>, hint: "←" },
          { key: "right", label: <>{copy.responses?.right}<ArrowRight className="size-5" aria-hidden /></>, hint: "→" },
        ]}
      />
    );
  };
}

/* ---------- Task switching ---------- */

function TsStim({ trial, phase }: { trial: Trial; phase: StimulusPhase }) {
  const s = trial.stimulus as TsStimulus;
  const copy = useExerciseCopy("task-switching");
  const parity = s.task === "parity";
  return (
    <div className="flex flex-col items-center gap-4">
      <span className="text-sm font-semibold tracking-wide" style={{ color: parity ? "var(--stim-cue-a)" : "var(--stim-cue-b)" }}>
        {parity ? copy.responses?.parity : copy.responses?.magnitude}
      </span>
      <div
        className="flex size-40 items-center justify-center border-4 md:size-48"
        style={{
          borderColor: parity ? "var(--stim-cue-a)" : "var(--stim-cue-b)",
          borderRadius: parity ? "12px" : "9999px",
          transform: parity ? "rotate(45deg) scale(0.8)" : undefined,
        }}
      >
        <span className="tnum text-[4rem] font-semibold leading-none" style={{ transform: parity ? "rotate(-45deg)" : undefined }}>
          {phase === "cue" ? "" : s.digit}
        </span>
      </div>
    </div>
  );
}

function TsPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("task-switching");
  const r = copy.responses!;
  return (
    <ChoicePad
      respond={respond}
      disabled={disabled}
      options={[
        { key: "left", hint: "←", label: <span className="flex flex-col text-sm leading-tight"><span>{r.odd}</span><span className="text-ink-muted">{r.low}</span></span> },
        { key: "right", hint: "→", label: <span className="flex flex-col text-sm leading-tight"><span>{r.even}</span><span className="text-ink-muted">{r.high}</span></span> },
      ]}
    />
  );
}

/* ---------- N-back ---------- */

const NB_SHAPES: ShapeKind[] = ["circle", "square", "triangle", "diamond", "star", "hexagon", "cross", "ring"];

function NBackStim({ trial, phase }: { trial: Trial; phase: StimulusPhase }) {
  const s = trial.stimulus as NBackStimulus;
  const visible = phase !== "masked";
  if (s.variant === "position") {
    return (
      <div className="grid size-[min(280px,70vw)] grid-cols-3 gap-2" aria-label={visible ? `${s.item + 1}` : undefined}>
        {Array.from({ length: 9 }, (_, i) => (
          <span key={i} className={cn("rounded-[10px] border", visible && i === s.item ? "border-[var(--stim-lit)] bg-[var(--stim-lit)]" : "border-line bg-surface")} />
        ))}
      </div>
    );
  }
  return visible ? <Shape kind={NB_SHAPES[s.item]} tone={1} patterns={false} size={140} className="text-ink" /> : <span aria-hidden className="text-2xl text-line-strong">+</span>;
}

function NBackPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("n-back");
  return (
    <button
      type="button"
      {...press(respond, "match")}
      aria-disabled={disabled}
      className="mx-auto flex h-20 w-full max-w-md flex-col items-center justify-center rounded-[18px] border border-line-strong bg-surface font-semibold select-none active:scale-[0.98] active:bg-surface-2"
    >
      {copy.responses?.match}
      <span className="text-xs font-normal text-ink-muted">Razmak / J</span>
    </button>
  );
}

/* ---------- Symbol matching ---------- */

/** Four tones that differ in hue and lightness: orange, blue, green, reddish purple. */
const SM_TONES = [0, 1, 2, 5];

function SmStim({ trial, patterns }: { trial: Trial; patterns: boolean }) {
  const s = trial.stimulus as SmStimulus;
  const row = (g: SmStimulus["left"]) => (
    <div className="flex items-center gap-1.5 rounded-[14px] bg-surface p-3 md:gap-2 md:p-4">
      {g.map((x, i) => (
        <Shape key={i} kind={x.shape} tone={SM_TONES[x.tone]} patterns={patterns} size="clamp(34px, 9vw, 56px)" />
      ))}
    </div>
  );
  return (
    <div className="flex flex-wrap items-center justify-center gap-4 md:gap-8">
      {row(s.left)}
      <span aria-hidden className="text-ink-muted">?</span>
      {row(s.right)}
    </div>
  );
}

function SmPad({ respond, disabled }: { respond: Respond; disabled: boolean }) {
  const copy = useExerciseCopy("symbol-matching");
  return (
    <ChoicePad
      respond={respond}
      disabled={disabled}
      options={[
        { key: "different", label: <><ArrowLeft className="size-4" aria-hidden />{copy.responses?.different}</>, hint: "F" },
        { key: "same", label: <>{copy.responses?.same}<ArrowRight className="size-4" aria-hidden /></>, hint: "J" },
      ]}
    />
  );
}

/* ---------- Rule shift ---------- */

/** Reference-card colours: red, green, yellow, blue (Okabe–Ito steps that stay distinct). */
const RS_TONES = [3, 2, 6, 1];

function RsCardView({ count, shape, tone, patterns, small }: { count: number; shape: number; tone: number; patterns: boolean; small?: boolean }) {
  return (
    <div className={cn("grid place-content-center place-items-center gap-1.5 rounded-[12px] border border-line bg-surface", count > 2 ? "grid-cols-2" : "grid-cols-1", small ? "aspect-[3/4] w-full p-2" : "h-40 w-32 p-3")}>
      {Array.from({ length: count }, (_, i) => (
        <Shape key={i} kind={REFERENCE_SHAPES[shape]} tone={RS_TONES[tone]} patterns={patterns} size={small ? "clamp(16px,4.5vw,26px)" : 34} />
      ))}
    </div>
  );
}

function RsStim({ trial, patterns }: { trial: Trial; patterns: boolean }) {
  const { card } = trial.stimulus as RsStimulus;
  return <RsCardView count={card.count + 1} shape={card.shape} tone={card.color} patterns={patterns} />;
}

function RsPad({ respond, disabled, patterns }: { respond: Respond; disabled: boolean; patterns: boolean }) {
  return (
    <div className="mx-auto grid w-full max-w-lg grid-cols-4 gap-2.5">
      {[0, 1, 2, 3].map((i) => (
        <button key={i} type="button" {...press(respond, String(i))} aria-disabled={disabled} aria-label={`${i + 1}`} className={cn("rounded-[14px] transition-transform active:scale-[0.97]", disabled && "opacity-70")}>
          <RsCardView count={i + 1} shape={i} tone={i} patterns={patterns} small />
        </button>
      ))}
    </div>
  );
}

/* ---------- Pattern recognition ---------- */

function PrCellView({ cell, patterns, size = 22 }: { cell: PrCell; patterns: boolean; size?: number | string }) {
  return (
    <div className="flex size-full flex-wrap items-center justify-center gap-0.5">
      {Array.from({ length: cell.count }, (_, i) => (
        <Shape key={i} kind={cell.shape} tone={cell.tone + 2} patterns={patterns} size={size} />
      ))}
    </div>
  );
}

function PrStim({ trial, patterns }: { trial: Trial; patterns: boolean }) {
  const s = trial.stimulus as PrStimulus;
  return (
    <div className="grid w-[min(330px,82vw)] grid-cols-3 gap-1.5 rounded-[var(--radius-lg)] bg-surface p-2">
      {[...s.cells, null].map((c, i) => (
        <div key={i} className={cn("aspect-square rounded-[10px] border p-1", c ? "border-line" : "border-dashed border-line-strong")}>
          {c ? <PrCellView cell={c} patterns={patterns} size="clamp(14px,4.2vw,24px)" /> : <span className="flex size-full items-center justify-center text-2xl text-ink-muted">?</span>}
        </div>
      ))}
    </div>
  );
}

function PrPad({ trial, respond, disabled, patterns }: { trial: Trial | null; respond: Respond; disabled: boolean; patterns: boolean }) {
  if (!trial) return <div className="h-24" />;
  const s = trial.stimulus as PrStimulus;
  return (
    <div className={cn("mx-auto grid w-full gap-2", s.options.length > 4 ? "max-w-[330px] grid-cols-3" : "max-w-[440px] grid-cols-4")}>
      {s.options.map((o, i) => (
        <button key={i} type="button" onClick={(e) => respond(String(i), e.detail === 0 ? "keyboard" : "mouse")} aria-disabled={disabled} aria-label={`${i + 1}`} className="aspect-[4/3] rounded-[12px] border border-line bg-surface p-1.5 hover:border-line-strong">
          <PrCellView cell={o} patterns={patterns} size="clamp(14px,4.2vw,24px)" />
        </button>
      ))}
    </div>
  );
}

/* ---------- registry ---------- */

export function getAdapter(id: ExerciseId, params: Record<string, unknown>): TaskAdapter {
  switch (id) {
    case "stroop": {
      const colors = Number(params.colors ?? 4);
      return {
        Stimulus: StroopStim,
        Pad: makeStroopPad(colors),
        keys: Object.fromEntries(STROOP_COLORS.map((c, i) => [String(i + 1), c])),
        keyHint: params.adaptive ? "1–6" : `1–${colors}`,
      };
    }
    case "visual-search":
      return { Stimulus: SearchStim, Pad: SearchPad, keys: { f: "absent", F: "absent", ArrowLeft: "absent", j: "present", J: "present", ArrowRight: "present" }, keyHint: "F / J ili ← / →", stageClass: "min-h-[240px] md:min-h-[380px]" };
    case "sustained-attention":
      return { Stimulus: SartStim, Pad: SartPad, keys: SPACE, keyHint: "razmak" };
    case "go-no-go":
      return { Stimulus: GngStim, Pad: GngPad, keys: SPACE, keyHint: "razmak" };
    case "flanker":
      return { Stimulus: FlankerStim, Pad: LeftRightPad({ id: "flanker" }), keys: { ArrowLeft: "left", ArrowRight: "right", f: "left", j: "right" }, keyHint: "← / →" };
    case "task-switching":
      return { Stimulus: TsStim, Pad: TsPad, keys: { ArrowLeft: "left", ArrowRight: "right", f: "left", j: "right" }, keyHint: "← / →" };
    case "n-back":
      return { Stimulus: NBackStim, Pad: NBackPad, keys: { " ": "match", j: "match", J: "match" }, keyHint: "razmak ili J" };
    case "symbol-matching":
      return { Stimulus: SmStim, Pad: SmPad, keys: { f: "different", F: "different", ArrowLeft: "different", j: "same", J: "same", ArrowRight: "same" }, keyHint: "F / J ili ← / →" };
    case "rule-shift":
      return { Stimulus: RsStim, Pad: RsPad, keys: { "1": "0", "2": "1", "3": "2", "4": "3" }, keyHint: "1–4", stageClass: "min-h-[200px]" };
    case "pattern-recognition":
      return { Stimulus: PrStim, Pad: PrPad, keys: { "1": "0", "2": "1", "3": "2", "4": "3", "5": "4", "6": "5" }, keyHint: "1–6", stageClass: "min-h-[340px]" };
    default:
      throw new Error(`No adapter for ${id}`);
  }
}
