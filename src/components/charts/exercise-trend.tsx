"use client";

import { CartesianGrid, Line, LineChart, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useMessages } from "@/data/hooks";

export interface TrendPoint {
  id: string;
  tick: string;
  score: number;
  demo: boolean;
}

/** Score per attempt. Demo attempts get hollow markers; user attempts are filled. */
export default function ExerciseTrend({
  data,
  label,
  unit,
  height = 160,
  domain,
}: {
  data: TrendPoint[];
  label: string;
  unit: string;
  height?: number;
  /** Fixed y-range (see honestDomain); avoids auto-scaling that exaggerates small changes. */
  domain?: [number, number];
}) {
  const m = useMessages();
  return (
    <div role="img" aria-label={label} style={{ height }} className="w-full">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke="var(--line)" />
          <XAxis dataKey="tick" tickLine={false} axisLine={false} tick={{ fill: "var(--ink-muted)", fontSize: 12 }} minTickGap={16} />
          <YAxis tickLine={false} axisLine={false} allowDecimals={false} tick={{ fill: "var(--ink-muted)", fontSize: 12 }} width={36} domain={domain ?? [0, "auto"]} />
          {domain && domain[0] < 0 ? <ReferenceLine y={0} stroke="var(--line-strong)" /> : null}
          <Tooltip
            cursor={{ stroke: "var(--line-strong)" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const p = payload[0].payload as TrendPoint;
              return (
                <div className="rounded-[10px] border border-line bg-surface px-3 py-2 text-sm shadow-lift">
                  <p className="font-medium">{p.tick}</p>
                  <p className="tnum text-ink-muted">
                    {p.score} {unit} {p.demo ? `(${m.common.demo})` : ""}
                  </p>
                </div>
              );
            }}
          />
          <Line
            type="linear"
            dataKey="score"
            stroke="var(--chart-mine)"
            strokeWidth={2}
            isAnimationActive={false}
            dot={(props) => {
              const { cx, cy, payload, index } = props as { cx: number; cy: number; payload: TrendPoint; index: number };
              return (
                <circle
                  key={index}
                  cx={cx}
                  cy={cy}
                  r={4}
                  strokeWidth={2}
                  stroke={payload.demo ? "var(--ink-muted)" : "var(--surface)"}
                  fill={payload.demo ? "var(--surface)" : "var(--chart-mine)"}
                />
              );
            }}
            activeDot={{ r: 6, stroke: "var(--surface)", strokeWidth: 2, fill: "var(--chart-mine)" }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
