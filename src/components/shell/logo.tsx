import { cn } from "@/lib/utils";

const QUADRANT = ["var(--cat-attention)", "var(--cat-memory)", "var(--cat-control)", "var(--cat-speed)"];

/** Wordmark with a ring of ticks in the four category colours — the attention ring in miniature. */
export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-ink", className)}>
      <svg viewBox="0 0 24 24" className="size-7" aria-hidden>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          return (
            <line
              key={i}
              x1={(12 + Math.cos(a) * 6).toFixed(2)}
              y1={(12 + Math.sin(a) * 6).toFixed(2)}
              x2={(12 + Math.cos(a) * 10.5).toFixed(2)}
              y2={(12 + Math.sin(a) * 10.5).toFixed(2)}
              strokeWidth={2.4}
              strokeLinecap="round"
              stroke={QUADRANT[Math.floor(i / 3)]}
            />
          );
        })}
        <circle cx="12" cy="12" r="2.2" fill="var(--ink)" />
      </svg>
      {withText ? <span className="font-display text-[1.15rem] font-bold tracking-tight">NeuroFocus</span> : null}
    </span>
  );
}
