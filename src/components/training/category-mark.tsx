import type { ExerciseCategory } from "@/domain/types";
import { cn } from "@/lib/utils";

/** Category identity: a glyph shape plus colour, so it never relies on colour alone. */
const GLYPH: Record<ExerciseCategory, string> = {
  attention: "M8 1a7 7 0 1 0 .01 0Z",
  memory: "M2 2h12v12H2Z",
  control: "M8 1.5 15 14.5H1Z",
  speed: "M8 0.5 15.5 8 8 15.5 0.5 8Z",
};

export function CategoryMark({ category, className }: { category: ExerciseCategory; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-3 shrink-0", className)} aria-hidden>
      <path d={GLYPH[category]} fill={`var(--cat-${category})`} />
    </svg>
  );
}
