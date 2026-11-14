import { cn } from "@/lib/utils";

/** Wordmark with a small ring of ticks — the attention ring in miniature. */
export function Logo({ className, withText = true }: { className?: string; withText?: boolean }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 text-ink", className)}>
      <svg viewBox="0 0 24 24" className="size-6" aria-hidden>
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2;
          const x1 = 12 + Math.cos(a) * 6.5;
          const y1 = 12 + Math.sin(a) * 6.5;
          const x2 = 12 + Math.cos(a) * 10;
          const y2 = 12 + Math.sin(a) * 10;
          return (
            <line
              key={i}
              x1={x1.toFixed(2)}
              y1={y1.toFixed(2)}
              x2={x2.toFixed(2)}
              y2={y2.toFixed(2)}
              strokeWidth={2}
              strokeLinecap="round"
              className={i < 9 ? "stroke-accent" : "stroke-line-strong"}
            />
          );
        })}
      </svg>
      {withText ? <span className="text-[1.0625rem] font-semibold tracking-tight">NeuroFocus</span> : null}
    </span>
  );
}
