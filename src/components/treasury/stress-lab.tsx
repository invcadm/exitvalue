"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { RotateCcw, TriangleAlert } from "lucide-react";
import { DataRow, Flag, MiniBar, Panel } from "@/components/ui";
import { computeStress, stressDefaults } from "@/lib/engine/portfolio";
import { fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { RiskReport, StressModel, StressShocks } from "@/lib/types";

function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  suffix,
  onChange,
  hint,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix: string;
  onChange: (v: number) => void;
  hint?: string;
}) {
  return (
    <label className="block">
      <span className="flex items-baseline justify-between gap-2">
        <span className="label">{label}</span>
        <span className="font-mono text-[11px] text-orange">
          {value > 0 && label.includes("price") ? "+" : ""}
          {value}{suffix}
        </span>
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="mt-2.5 w-full accent-[var(--orange)]"
      />
      {hint ? <span className="mt-1 block font-mono text-[9px] text-faint">{hint}</span> : null}
    </label>
  );
}

function FanTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: { dataKey: string; value: number; color: string }[];
  label?: number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded border border-line2 bg-bg px-2.5 py-2 shadow-xl">
      <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">month {label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} className="mt-0.5 font-mono text-[10px] num" style={{ color: p.color }}>
          {p.dataKey} · {fmtUsd(p.value)}
        </p>
      ))}
    </div>
  );
}

function Delta({ current, base }: { current: number; base: number }) {
  const delta = current - base;
  const pct = base > 0 ? (delta / base) * 100 : 0;
  return (
    <span className={`font-mono text-[9px] ${delta < 0 ? "text-red" : delta > 0 ? "text-green" : "text-faint"}`}>
      {delta >= 0 ? "+" : ""}
      {pct.toFixed(1)}% vs base
    </span>
  );
}

export function StressLab({
  model,
  report,
}: {
  model: StressModel;
  report: RiskReport;
}) {
  const [shocks, setShocks] = useState<StressShocks>(() => stressDefaults(model));
  const result = useMemo(() => computeStress(model, shocks), [model, shocks]);
  const baseRatio = model.baseDeterministicMonths > 0 ? result.scenarioMonths / model.baseDeterministicMonths : 1;
  const scenarioFan = result.fan;
  const varMax = Math.max(...report.var.contributions.map((c) => Math.abs(c.componentUsd)), 1);

  const update = (key: keyof StressShocks, value: number) =>
    setShocks((s) => ({ ...s, [key]: value }));

  return (
    <div className="grid gap-4 lg:grid-cols-[330px_minmax(0,1fr)]">
      <aside className="space-y-3">
        <Panel className="p-4">
          <div className="flex items-center justify-between">
            <p className="label">Scenario controls</p>
            <button
              type="button"
              onClick={() => setShocks(stressDefaults(model))}
              className="flex items-center gap-1 font-mono text-[9px] text-faint hover:text-muted"
            >
              <RotateCcw className="size-3" /> reset
            </button>
          </div>
          <div className="mt-5 space-y-5">
            <Slider
              label="SOL price shock"
              value={shocks.solPct}
              min={-60}
              max={20}
              suffix="%"
              onChange={(v) => update("solPct", v)}
              hint="Applies to SOL and majors; long-tail gets a 0.6 beta."
            />
            <Slider
              label="Long-tail drawdown"
              value={shocks.longtailPct}
              min={-80}
              max={0}
              suffix="%"
              onChange={(v) => update("longtailPct", v)}
              hint="AUR, WIF, BONK, PENGU, POPCAT, MOODENG, PNUT."
            />
            <Slider
              label="Stablecoin depeg"
              value={shocks.stableDepegPct}
              min={0}
              max={5}
              step={0.1}
              suffix="%"
              onChange={(v) => update("stableDepegPct", v)}
              hint="USDC is marked at par minus 2 bps in the base case."
            />
            <Slider
              label="Burn multiplier"
              value={shocks.burnMultiplier}
              min={0.5}
              max={2}
              step={0.05}
              suffix="×"
              onChange={(v) => update("burnMultiplier", v)}
              hint={`$${Math.round(model.burnUsd * shocks.burnMultiplier).toLocaleString()} / month.`}
            />
            <Slider
              label="Participation cap"
              value={shocks.participationPct}
              min={1}
              max={25}
              suffix="%"
              onChange={(v) => update("participationPct", v)}
              hint="Share of hourly volume you are willing to be."
            />
          </div>
        </Panel>

        <Panel className="p-4">
          <p className="label">Read the label</p>
          <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-muted">
            <p>
              The fan is the historical 5-day block bootstrap from the base case, scaled by the
              deterministic scenario ratio. Sliders do not re-run 3,000 paths on every pixel.
            </p>
            <p>
              Scenario shocks are explicit, not probabilities. A −40% SOL path is a question, not a
              forecast.
            </p>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <div className="rounded border border-line bg-bg/40 p-2.5">
              <p className="label">Scenario / base</p>
              <p className="mt-1 font-mono text-[12px] num text-orange">{(baseRatio * 100).toFixed(0)}%</p>
            </div>
            <div className="rounded border border-line bg-bg/40 p-2.5">
              <p className="label">Paths</p>
              <p className="mt-1 font-mono text-[12px] num">{report.runway.paths.toLocaleString()}</p>
            </div>
          </div>
        </Panel>
      </aside>

      <div className="min-w-0 space-y-4">
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: "Marked value", value: result.markedUsd, base: model.tokens.reduce((s, t) => s + t.valueUsd, 0), tone: "ink" },
            { label: "Realizable 1d", value: result.realizable1d, base: model.baseRealizable1d, tone: "orange" },
            { label: "Realizable 7d", value: result.realizable7d, base: model.baseRealizable7d, tone: "amber" },
            { label: "Realizable 30d", value: result.realizable30d, base: model.baseRealizable30d, tone: "ink" },
          ].map((card) => (
            <div key={card.label} className={`rounded-lg border p-3.5 ${card.tone === "orange" ? "border-orange/30 bg-orange/[0.045]" : "border-line bg-panel"}`}>
              <p className="label">{card.label}</p>
              <p className={`mt-2 font-display text-2xl leading-none tracking-[-0.05em] num ${card.tone === "orange" ? "text-orange" : card.tone === "amber" ? "text-amber" : "text-ink"}`}>
                {fmtUsd(card.value)}
              </p>
              <div className="mt-1.5">
                <Delta current={card.value} base={card.base} />
              </div>
            </div>
          ))}
        </div>

        <Panel className="p-4 sm:p-5">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="label">Runway under the scenario</p>
              <p className="mt-1 font-display text-3xl leading-none tracking-[-0.05em] num text-orange">
                {result.scenarioMonths.toFixed(1)}
                <span className="ml-1 text-[11px] font-normal tracking-normal text-faint">months</span>
              </p>
              <p className="mt-1 text-[11px] text-muted">
                Base deterministic {model.baseDeterministicMonths.toFixed(1)} mo · base p10/p50/p90{" "}
                {report.runway.monthsP10.toFixed(1)} / {report.runway.monthsP50.toFixed(1)} /{" "}
                {report.runway.monthsP90.toFixed(1)} mo
              </p>
            </div>
            <div className="flex gap-1.5">
              <Flag tone={result.scenarioMonths < 3 ? "red" : result.scenarioMonths < 6 ? "amber" : "green"}>
                {result.scenarioMonths < 3 ? "short runway" : result.scenarioMonths < 6 ? "watch" : "covered"}
              </Flag>
              <Flag>{shocks.burnMultiplier.toFixed(2)}× burn</Flag>
            </div>
          </div>

          <div className="mt-4 h-[280px] w-full">
            <ResponsiveContainer>
              <LineChart data={scenarioFan} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="2 4" />
                <XAxis
                  dataKey="month"
                  tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
                  tickLine={false}
                  axisLine={{ stroke: "var(--line)" }}
                  tickFormatter={(v: number) => `${v}mo`}
                />
                <YAxis
                  tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
                  tickFormatter={(v: number) => fmtUsd(v, { compact: true })}
                  tickLine={false}
                  axisLine={false}
                  width={48}
                />
                <Tooltip content={<FanTooltip />} cursor={{ stroke: "var(--line2)" }} />
                <Line type="monotone" dataKey="p90" stroke="var(--green)" strokeWidth={1.4} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="p50" stroke="var(--orange)" strokeWidth={1.8} dot={false} isAnimationActive={false} />
                <Line type="monotone" dataKey="p10" stroke="var(--red)" strokeWidth={1.4} dot={false} isAnimationActive={false} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="flex flex-wrap gap-4 font-mono text-[9px] text-faint">
            <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-green" /> p90</span>
            <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-orange" /> p50</span>
            <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-red" /> p10</span>
            <span className="ml-auto">scenario fan scaled {Math.round(baseRatio * 100)}% from base bootstrap</span>
          </div>
        </Panel>

        <div className="grid gap-4 lg:grid-cols-2">
          <Panel className="p-4">
            <p className="label">Scenario exit</p>
            <div className="mt-3">
              <DataRow label="Marked value" value={fmtUsdExact(result.markedUsd)} />
              <DataRow label="1-day capacity" value={fmtUsdExact(result.capacity1d)} tone="orange" />
              <DataRow label="1-day realizable" value={fmtUsdExact(result.realizable1d)} tone="orange" />
              <DataRow label="1-day haircut" value={fmtPctRaw(result.haircut1d * 100, 2)} tone={result.haircut1d > 0.05 ? "amber" : "green"} />
              <DataRow label="Not exitable in 1d" value={fmtUsdExact(result.notExitable1d)} tone="red" />
              <DataRow label="Monthly burn" value={fmtUsdExact(result.burnUsd)} />
            </div>
            <div className="mt-3">
              <MiniBar value={result.capacity1d} max={Math.max(1, result.markedUsd)} tone="orange" height={5} />
              <p className="mt-1 font-mono text-[9px] text-faint">
                {fmtPctRaw(result.capacity1d / Math.max(1, result.markedUsd) * 100, 1)} of marked can exit in 1d
              </p>
            </div>
          </Panel>

          <Panel className="p-4">
            <p className="label">VaR contribution · base case</p>
            <p className="mt-1 text-[11px] text-muted">
              {report.var.available
                ? `1-day VaR95 ${fmtPctRaw(report.var.var95Pct * 100, 1)}. Components sum to the portfolio loss at the 95th percentile.`
                : "VaR is unavailable for this snapshot: fewer than 10 aligned daily closes."}
            </p>
            <div className="mt-4 space-y-2">
              {report.var.available
                ? report.var.contributions
                    .slice()
                    .sort((a, b) => Math.abs(b.componentUsd) - Math.abs(a.componentUsd))
                    .map((c) => (
                  <div key={c.mint}>
                    <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                      <span className="text-muted">{c.symbol}</span>
                      <span className="text-faint">β {c.beta.toFixed(2)}</span>
                      <span className="ml-auto text-ink">{fmtUsd(Math.abs(c.componentUsd))}</span>
                    </div>
                    <div className="mt-1">
                      <MiniBar value={Math.abs(c.componentUsd)} max={varMax} tone={c.componentUsd > 0 ? "red" : "green"} height={3} />
                    </div>
                  </div>
                    ))
                : null}
            </div>
            <div className="mt-4 flex items-start gap-2 rounded border border-amber/25 bg-amber/5 p-2.5">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-amber" />
              <p className="text-[10px] leading-relaxed text-muted">
                Historical VaR is unconditional. The scenario sliders are separate explicit shocks;
                they do not reweight the historical distribution.
              </p>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
