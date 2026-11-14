import { cn } from "@/lib/utils";

/**
 * A flattened attention ring: one session as a bar, length = focused share of
 * planned time, with a reed notch for every logged distraction.
 */
export function AttentionLine({
  plannedSeconds,
  focusedSeconds,
  offsets,
  demo,
  label,
  className,
}: {
  plannedSeconds: number;
  focusedSeconds: number;
  offsets: number[];
  demo?: boolean;
  label: string;
  className?: string;
}) {
  const share = plannedSeconds > 0 ? Math.min(1, focusedSeconds / plannedSeconds) : 0;
  return (
    <div role="img" aria-label={label} className={cn("relative h-2 w-full rounded-full bg-surface-2", className)}>
      <div
        className={cn("absolute inset-y-0 left-0 rounded-full", demo ? "hatch border border-line-strong" : "bg-accent")}
        style={{ width: `${share * 100}%` }}
      />
      {offsets.map((o, i) => (
        <span
          key={i}
          aria-hidden
          className="absolute -top-1 h-4 w-[3px] -translate-x-1/2 rounded-full bg-reed ring-2 ring-bg"
          style={{ left: `${Math.min(1, o / Math.max(1, plannedSeconds)) * 100}%` }}
        />
      ))}
    </div>
  );
}
