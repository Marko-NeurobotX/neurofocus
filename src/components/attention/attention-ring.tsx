import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const TICKS = 60;
const r2 = (n: number) => Math.round(n * 100) / 100;

/**
 * The NeuroFocus signature: 60 ticks that empty clockwise as focused time passes.
 * Each logged distraction leaves a reed-coloured notch outside the ring at that moment.
 */
export function AttentionRing({
  elapsed,
  markers = [],
  label,
  children,
  className,
  dimmed,
}: {
  /** 0–1 share of planned time already focused. */
  elapsed: number;
  /** 0–1 positions of logged distractions. */
  markers?: number[];
  label: string;
  children?: ReactNode;
  className?: string;
  dimmed?: boolean;
}) {
  const size = 320;
  const c = size / 2;
  const outer = 136;
  const spent = Math.floor(Math.min(1, Math.max(0, elapsed)) * TICKS);

  return (
    <div className={cn("relative aspect-square w-full", className)}>
      <svg viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label} className="size-full">
        {Array.from({ length: TICKS }, (_, i) => {
          const a = (i / TICKS) * Math.PI * 2 - Math.PI / 2;
          const major = i % 5 === 0;
          const inner = outer - (major ? 18 : 12);
          const isSpent = i < spent;
          return (
            <line
              key={i}
              x1={r2(c + Math.cos(a) * inner)}
              y1={r2(c + Math.sin(a) * inner)}
              x2={r2(c + Math.cos(a) * outer)}
              y2={r2(c + Math.sin(a) * outer)}
              strokeWidth={major ? 3 : 2}
              strokeLinecap="round"
              className={cn(
                "transition-[stroke] duration-500",
                isSpent ? "stroke-line" : dimmed ? "stroke-ink-muted" : "stroke-accent",
              )}
            />
          );
        })}
        {markers.map((m, i) => {
          const a = Math.min(1, Math.max(0, m)) * Math.PI * 2 - Math.PI / 2;
          return (
            <circle
              key={i}
              cx={r2(c + Math.cos(a) * (outer + 12))}
              cy={r2(c + Math.sin(a) * (outer + 12))}
              r={4.5}
              className="fill-reed"
            />
          );
        })}
      </svg>
      {children ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
      ) : null}
    </div>
  );
}
