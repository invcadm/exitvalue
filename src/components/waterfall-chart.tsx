"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { fmtUsd } from "@/lib/format";
import type { WaterfallStep } from "@/lib/types";

type Row = {
  label: string;
  base: number;
  delta: number;
  total: number;
  kind: WaterfallStep["kind"];
};

function rowsFor(steps: WaterfallStep[]): Row[] {
  let running = 0;
  return steps.map((step) => {
    if (step.kind === "start") {
      running = step.value;
      return { label: step.label, base: 0, delta: step.value, total: running, kind: step.kind };
    }
    if (step.kind === "negative") {
      const next = running + step.value;
      const row = {
        label: step.label,
        base: next,
        delta: Math.abs(step.value),
        total: next,
        kind: step.kind,
      };
      running = next;
      return row;
    }
    running = step.value;
    return { label: step.label, base: 0, delta: step.value, total: running, kind: step.kind };
  });
}

function TooltipContent({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: Row }[];
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0].payload;
  return (
    <div className="rounded border border-line2 bg-bg px-2.5 py-2 shadow-xl">
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">{row.label}</p>
      <p className="mt-1 font-mono text-[12px] num text-ink">{fmtUsd(row.total, { compact: false })}</p>
    </div>
  );
}

export function WaterfallChart({ steps, height = 280 }: { steps: WaterfallStep[]; height?: number }) {
  const data = rowsFor(steps);
  return (
    <div style={{ width: "100%", height }}>
      <ResponsiveContainer>
        <BarChart
          data={data}
          layout="vertical"
          margin={{ top: 4, right: 16, bottom: 4, left: 0 }}
          barCategoryGap="30%"
        >
          <CartesianGrid horizontal={false} stroke="var(--line)" strokeDasharray="2 4" />
          <XAxis
            type="number"
            tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
            tickLine={false}
            axisLine={{ stroke: "var(--line)" }}
            tickFormatter={(v: number) => fmtUsd(v, { compact: true })}
          />
          <YAxis
            type="category"
            dataKey="label"
            tick={{ fill: "var(--muted)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
            tickLine={false}
            axisLine={false}
            width={136}
          />
          <Tooltip content={<TooltipContent />} cursor={{ fill: "rgba(237,241,233,0.035)" }} />
          <Bar dataKey="base" stackId="a" fill="transparent" isAnimationActive={false} />
          <Bar dataKey="delta" stackId="a" isAnimationActive={false} radius={[0, 2, 2, 0]}>
            {data.map((row) => (
              <Cell
                key={row.label}
                fill={
                  row.kind === "start"
                    ? "var(--muted)"
                    : row.kind === "end"
                      ? "var(--orange)"
                      : row.label.startsWith("Not")
                        ? "var(--red)"
                        : row.label.startsWith("Price")
                          ? "var(--amber)"
                          : "var(--faint)"
                }
              />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
