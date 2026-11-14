import { useMessages } from "@/data/hooks";

/** Urges per 3-hour block. Plain HTML columns: small, accessible, no chart library needed. */
export function HourBlocks({ blocks, label }: { blocks: { start: number; mine: number; demo: number }[]; label: string }) {
  const m = useMessages();
  const max = Math.max(1, ...blocks.map((b) => b.mine + b.demo));
  return (
    <figure className="flex flex-col gap-2">
      <div className="flex h-28 items-end gap-1.5" role="img" aria-label={label}>
        {blocks.map((b) => {
          const total = b.mine + b.demo;
          return (
            <div
              key={b.start}
              className="flex h-full flex-1 flex-col justify-end gap-[2px]"
              title={`${String(b.start).padStart(2, "0")}–${String(b.start + 3).padStart(2, "0")}h: ${total}${b.demo ? ` (${m.common.demo} ${b.demo})` : ""}`}
            >
              {b.demo > 0 ? (
                <div className="hatch rounded-t-[4px] border border-line-strong" style={{ height: `${(b.demo / max) * 100}%` }} />
              ) : null}
              {b.mine > 0 ? (
                <div className={b.demo > 0 ? "bg-chart-mine" : "rounded-t-[4px] bg-chart-mine"} style={{ height: `${(b.mine / max) * 100}%` }} />
              ) : null}
              {total === 0 ? <div className="h-[2px] rounded-full bg-line" /> : null}
            </div>
          );
        })}
      </div>
      <div className="flex gap-1.5 text-[0.6875rem] text-ink-muted tnum" aria-hidden>
        {blocks.map((b) => (
          <span key={b.start} className="flex-1 text-center">
            {b.start}h
          </span>
        ))}
      </div>
      <figcaption className="sr-only">
        {blocks.map((b) => `${b.start}–${b.start + 3}h: ${b.mine + b.demo}`).join(", ")}
      </figcaption>
    </figure>
  );
}
