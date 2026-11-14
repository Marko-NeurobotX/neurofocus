import { useMessages } from "@/data/hooks";

export function SourceLegend({ showDemo }: { showDemo: boolean }) {
  const m = useMessages();
  if (!showDemo) return null;
  return (
    <ul className="flex flex-wrap gap-4 text-sm text-ink-muted">
      <li className="flex items-center gap-2">
        <span aria-hidden className="inline-block size-3 rounded-[3px] bg-chart-mine" />
        {m.insights.legendMine}
      </li>
      <li className="flex items-center gap-2">
        <span aria-hidden className="hatch inline-block size-3 rounded-[3px] border border-line-strong" />
        {m.insights.legendDemo}
      </li>
    </ul>
  );
}
