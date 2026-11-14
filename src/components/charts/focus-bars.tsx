"use client";

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMessages } from "@/data/hooks";
import type { DayBucket } from "@/lib/stats";

/**
 * Focus minutes per day. User minutes are solid; demo minutes are hatched and
 * stacked on top, so the two sources never look alike.
 */
export default function FocusBars({
  data,
  label,
  formatTick,
  height = 200,
}: {
  data: DayBucket[];
  label: string;
  formatTick: (d: Date) => string;
  height?: number;
}) {
  const m = useMessages();
  const rows = data.map((d) => ({ ...d, tick: formatTick(d.date) }));
  const many = rows.length > 14;
  const anyDemo = rows.some((r) => r.demo > 0);

  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={rows} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={many ? "20%" : "30%"}>
          <defs>
            <pattern id="demo-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(135)">
              <rect width="6" height="6" fill="var(--surface-2)" />
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink-muted)" strokeOpacity="0.45" strokeWidth="3" />
            </pattern>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeWidth={1} />
          <XAxis
            dataKey="tick"
            tickLine={false}
            axisLine={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
            interval={many ? "preserveStartEnd" : 0}
            minTickGap={8}
          />
          <YAxis
            tickLine={false}
            axisLine={false}
            allowDecimals={false}
            tick={{ fill: "var(--ink-muted)", fontSize: 12 }}
            width={36}
          />
          <Tooltip
            cursor={{ fill: "var(--surface-2)", opacity: 0.6 }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const row = payload[0].payload as (typeof rows)[number];
              return (
                <div className="rounded-[10px] border border-line bg-surface px-3 py-2 text-sm shadow-lift">
                  <p className="font-medium">{row.tick}</p>
                  <p className="tnum text-ink-muted">
                    <span className="mr-1.5 inline-block size-2 rounded-full bg-chart-mine" />
                    {m.insights.legendMine}: {m.common.minutes(row.mine)}
                  </p>
                  {row.demo > 0 ? (
                    <p className="tnum text-ink-muted">
                      <span className="hatch mr-1.5 inline-block size-2 rounded-full" />
                      {m.insights.legendDemo}: {m.common.minutes(row.demo)}
                    </p>
                  ) : null}
                </div>
              );
            }}
          />
          <Bar dataKey="mine" stackId="a" fill="var(--chart-mine)" maxBarSize={24} radius={anyDemo ? 0 : [4, 4, 0, 0]} isAnimationActive={false} stroke="var(--bg)" strokeWidth={1} />
          <Bar dataKey="demo" stackId="a" fill="url(#demo-hatch)" maxBarSize={24} radius={[4, 4, 0, 0]} isAnimationActive={false} stroke="var(--bg)" strokeWidth={1} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
