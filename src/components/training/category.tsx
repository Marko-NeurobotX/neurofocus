import type { ExerciseCategory } from "@/domain/types";
import { cn } from "@/lib/utils";

/**
 * Category visual system. Every category has a vivid tone (fills, marks), an
 * ink tone (text, ≥ 4.5:1), a soft tint (backgrounds) and a geometric emblem,
 * so identity never depends on colour alone.
 */
export const CATEGORY_CLASSES: Record<ExerciseCategory, { fill: string; ink: string; soft: string; border: string }> = {
  attention: { fill: "bg-cat-attention", ink: "text-cat-attention-ink", soft: "bg-cat-attention-soft", border: "border-cat-attention" },
  memory: { fill: "bg-cat-memory", ink: "text-cat-memory-ink", soft: "bg-cat-memory-soft", border: "border-cat-memory" },
  control: { fill: "bg-cat-control", ink: "text-cat-control-ink", soft: "bg-cat-control-soft", border: "border-cat-control" },
  speed: { fill: "bg-cat-speed", ink: "text-cat-speed-ink", soft: "bg-cat-speed-soft", border: "border-cat-speed" },
};

const v = (c: ExerciseCategory) => `var(--cat-${c})`;

/**
 * Emblems drawn from each function's laboratory motif:
 * attention = target and crosshair, memory = sequence on a grid,
 * control = go circle beside a stop square, speed = two shapes compared at a glance.
 */
export function CategoryEmblem({ category, className, title }: { category: ExerciseCategory; className?: string; title?: string }) {
  const c = v(category);
  return (
    <svg viewBox="0 0 48 48" className={cn("size-10 shrink-0", className)} role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {category === "attention" ? (
        <>
          <circle cx="24" cy="24" r="19" fill="none" stroke={c} strokeWidth="3" />
          <circle cx="24" cy="24" r="11" fill="none" stroke={c} strokeWidth="3" />
          <circle cx="24" cy="24" r="4" fill="var(--ink)" />
          <path d="M24 1v8M24 39v8M1 24h8M39 24h8" stroke="var(--ink)" strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : null}
      {category === "memory" ? (
        <>
          {[0, 1, 2].flatMap((r) =>
            [0, 1, 2].map((col) => {
              const lit = (r === 0 && col === 0) || (r === 1 && col === 2) || (r === 2 && col === 1);
              return <rect key={`${r}${col}`} x={4 + col * 14} y={4 + r * 14} width="12" height="12" rx="3" fill={lit ? c : "none"} stroke={lit ? c : "var(--line-strong)"} strokeWidth="1.5" />;
            }),
          )}
          <path d="M10 10 L38 24 L24 38" fill="none" stroke="var(--ink)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="1 4" />
        </>
      ) : null}
      {category === "control" ? (
        <>
          <circle cx="15" cy="24" r="11" fill={c} />
          <rect x="27" y="13" width="20" height="22" rx="3" fill="none" stroke="var(--ink)" strokeWidth="3" />
          <path d="M31 17 L43 31" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
        </>
      ) : null}
      {category === "speed" ? (
        <>
          <path d="M14 8 L24 18 L14 28 L4 18Z" fill={c} />
          <path d="M34 20 L44 30 L34 40 L24 30Z" fill="none" stroke="var(--ink)" strokeWidth="3" strokeLinejoin="round" />
          <path d="M28 8h14M32 13h10M4 38h10M4 43h14" stroke={c} strokeWidth="2.5" strokeLinecap="round" />
        </>
      ) : null}
    </svg>
  );
}

/** Small inline marker: the emblem's base shape in the category colour. */
const GLYPH: Record<ExerciseCategory, string> = {
  attention: "M8 1a7 7 0 1 0 .01 0Z",
  memory: "M2 2h12v12H2Z",
  control: "M8 1.5 15 14.5H1Z",
  speed: "M8 0.5 15.5 8 8 15.5 0.5 8Z",
};

export function CategoryMark({ category, className }: { category: ExerciseCategory; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-3 shrink-0", className)} aria-hidden>
      <path d={GLYPH[category]} fill={v(category)} />
    </svg>
  );
}

/** Category label with mark, in the category's readable ink colour. */
export function CategoryChip({ category, label, className }: { category: ExerciseCategory; label: string; className?: string }) {
  const k = CATEGORY_CLASSES[category];
  return (
    <span className={cn("inline-flex h-7 items-center gap-1.5 rounded-full px-2.5 text-xs font-semibold", k.soft, k.ink, className)}>
      <CategoryMark category={category} />
      {label}
    </span>
  );
}
