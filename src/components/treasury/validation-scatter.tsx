"use client";

import {
  CartesianGrid,
  Legend,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from "recharts";
import { fmtBps, fmtUsd } from "@/lib/format";
import type { ValidationQuote } from "@/lib/types";

const TOKEN_COLORS: Record<string, string> = {
  SOL: "var(--accent)",
  WIF: "var(--green)",
  TRUMP: "var(--amber)",
};

type Point = ValidationQuote & { x: number; y: number; z: number };

function TooltipContent({ active, payload }: { active?: boolean; payload?: { payload: Point }[] }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded border border-line2 bg-bg px-2.5 py-2 shadow-xl">
      <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
        {p.tokenSymbol} · {fmtUsd(p.sizeUsd)}
      </p>
      <p className="mt-1 font-mono text-[10px] text-ink">model {fmtBps(p.modelImpactBps)}</p>
      <p className="font-mono text-[10px] text-muted">jupiter {fmtBps(p.jupiterImpactBps)}</p>
      <p className={`mt-1 font-mono text-[10px] ${Math.abs(p.errorBps) <= 100 ? "text-green" : "text-amber"}`}>
        error {p.errorBps > 0 ? "+" : ""}{p.errorBps.toFixed(0)} bps
      </p>
    </div>
  );
}

export function ValidationScatter({ quotes }: { quotes: ValidationQuote[] }) {
  const byToken = Object.entries(
    quotes.reduce<Record<string, Point[]>>((acc, q) => {
      const point = {
        ...q,
        x: Math.max(1, q.modelImpactBps),
        y: Math.max(1, q.jupiterImpactBps),
        z: Math.max(8, Math.sqrt(q.sizeUsd) / 4),
      };
      acc[q.tokenSymbol] = [...(acc[q.tokenSymbol] ?? []), point];
      return acc;
    }, {}),
  );

  return (
    <div className="h-[340px] w-full">
      <ResponsiveContainer>
        <ScatterChart margin={{ top: 8, right: 12, bottom: 8, left: 0 }}>
          <CartesianGrid stroke="var(--line)" strokeDasharray="2 4" />
          <XAxis
            type="number"
            dataKey="x"
            name="model"
            scale="log"
            domain={[1, 10000]}
            tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
            tickFormatter={(v: number) => `${v.toFixed(0)}`}
            tickLine={false}
            axisLine={{ stroke: "var(--line)" }}
            label={{ value: "model impact (bps, log)", fill: "var(--faint)", fontSize: 9, position: "insideBottom", offset: -4 }}
          />
          <YAxis
            type="number"
            dataKey="y"
            name="jupiter"
            scale="log"
            domain={[1, 10000]}
            tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
            tickFormatter={(v: number) => `${v.toFixed(0)}`}
            tickLine={false}
            axisLine={false}
            width={42}
            label={{ value: "Jupiter (bps, log)", fill: "var(--faint)", fontSize: 9, angle: -90, position: "insideLeft" }}
          />
          <ZAxis type="number" dataKey="z" range={[20, 180]} />
          <ReferenceLine
            segment={[
              { x: 1, y: 1 },
              { x: 10000, y: 10000 },
            ]}
            stroke="var(--muted)"
            strokeDasharray="3 4"
            strokeOpacity={0.6}
          />
          <Tooltip content={<TooltipContent />} cursor={{ strokeDasharray: "3 3" }} />
          <Legend
            verticalAlign="top"
            align="right"
            iconType="circle"
            wrapperStyle={{ fontSize: 9, fontFamily: "var(--font-plex-mono)", color: "var(--muted)" }}
          />
          {byToken.map(([token, points]) => (
            <Scatter
              key={token}
              name={token}
              data={points}
              fill={TOKEN_COLORS[token] ?? "var(--cyan)"}
              fillOpacity={0.8}
              isAnimationActive={false}
            />
          ))}
        </ScatterChart>
      </ResponsiveContainer>
    </div>
  );
}
