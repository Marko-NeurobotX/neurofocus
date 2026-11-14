import { Shape } from "@/components/training/stimuli/shape";
import type { ExerciseId } from "@/domain/types";

/** Small illustration drawn from each exercise's own stimuli. Decorative. */
export function ExerciseGlyph({ id }: { id: ExerciseId }) {
  const box = "flex size-16 shrink-0 items-center justify-center rounded-[14px] bg-surface";
  // Grid glyphs must not also be flex containers, or their cells collapse.
  const gridBox = "grid size-16 shrink-0 place-items-center rounded-[14px] bg-surface";
  switch (id) {
    case "stroop":
      return <div className={`${box} text-[0.8rem] font-bold`} style={{ color: "var(--stroop-blue)" }} aria-hidden>ŽUTA</div>;
    case "visual-search":
      return (
        <div className={`${gridBox} grid-cols-3 gap-0.5 p-2`} aria-hidden>
          {["square", "circle", "square", "circle", "square", "circle"].map((k, i) => (
            <Shape key={i} kind={k as "circle"} tone={i === 1 ? 0 : k === "square" ? 0 : 1} patterns={false} size={12} />
          ))}
        </div>
      );
    case "sustained-attention":
      return <div className={`${box} tnum gap-1 text-lg font-semibold`} aria-hidden><span>7</span><span className="text-reed">3</span><span className="text-sm">5</span></div>;
    case "memory-grid":
      return (
        <div className={`${gridBox} grid-cols-3 gap-1 p-2.5`} aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (
            <span key={i} className={`aspect-square w-full rounded-[3px] ${[1, 5, 6].includes(i) ? "bg-[var(--cat-memory)]" : "bg-surface-2"}`} />
          ))}
        </div>
      );
    case "n-back":
      return <div className={`${box} gap-1 text-[0.7rem] font-semibold text-ink-muted`} aria-hidden><Shape kind="star" tone={1} patterns={false} size={18} />N–2<Shape kind="star" tone={1} patterns={false} size={18} /></div>;
    case "sequence-recall":
      return <div className={`${box} gap-0.5`} aria-hidden>{(["triangle", "circle", "diamond"] as const).map((k, i) => <Shape key={k} kind={k} tone={[2, 0, 3][i]} patterns={false} size={16} />)}</div>;
    case "go-no-go":
      return <div className={`${box} gap-2`} aria-hidden><span className="size-6 rounded-full bg-[var(--cat-control)]" /><span className="size-5 rounded-[3px] bg-ink-muted" /></div>;
    case "task-switching":
      return <div className={`${box} gap-1.5`} aria-hidden><span className="flex size-6 rotate-45 items-center justify-center border-2 border-[var(--cat-attention)] text-[0.6rem]"><span className="-rotate-45">7</span></span><span className="flex size-6 items-center justify-center rounded-full border-2 border-[var(--cat-control)] text-[0.6rem]">4</span></div>;
    case "flanker":
      return <div className={`${box} text-lg font-semibold tracking-tight`} aria-hidden>→→←→→</div>;
    case "symbol-matching":
      return <div className={`${box} gap-1`} aria-hidden><Shape kind="hexagon" tone={2} patterns={false} size={18} /><span className="text-xs text-ink-muted">=</span><Shape kind="hexagon" tone={2} patterns={false} size={18} /></div>;
    case "rule-shift":
      return <div className={`${box} gap-1`} aria-hidden><Shape kind="star" tone={1} patterns={false} size={16} /><Shape kind="star" tone={1} patterns={false} size={16} /><Shape kind="cross" tone={2} patterns={false} size={16} /></div>;
    case "pattern-recognition":
      return (
        <div className={`${gridBox} grid-cols-3 gap-0.5 p-2`} aria-hidden>
          {Array.from({ length: 9 }, (_, i) => (i === 8 ? <span key={i} className="rounded-[2px] border border-dashed border-line-strong" /> : <Shape key={i} kind="circle" tone={2 + (i % 3)} patterns={false} size={11} />))}
        </div>
      );
  }
}
