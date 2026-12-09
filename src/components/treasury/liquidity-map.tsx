"use client";

import { useMemo, useState } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowUpRight, Info } from "lucide-react";
import { MiniBar, Panel, Sparkline } from "@/components/ui";
import { allocateAcrossPools, notionalAtHaircut } from "@/lib/engine/amm";
import { fmtAmount, fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { Assumptions, TokenCategory } from "@/lib/types";

export type LiquidityPool = {
  id: string;
  name: string;
  dex: string;
  reserveUsd: number;
  depthUsd: number;
  feeBps: number;
  volume24hUsd: number;
  medianHourlyVolumeUsd: number;
  volumeBasis?: "median" | "mean";
  clmm: boolean;
  method: string;
  tradesUsed: number;
};

export type LiquidityToken = {
  mint: string;
  symbol: string;
  name: string;
  category: TokenCategory;
  valueUsd: number;
  priceUsd: number;
  amount: number;
  ownPoolSharePct: number;
  daysToExitHalf: number;
  top40HolderPct?: number;
  marketCapUsd?: number;
  sparkline: number[];
  pools: LiquidityPool[];
};

function buildCurve(token: LiquidityToken, points = 64) {
  const max = Math.max(token.valueUsd * 1.15, 1);
  const pools = token.pools
    .filter((p) => p.depthUsd > 0)
    .map((p) => ({ id: p.id, depthUsd: p.depthUsd, feeBps: p.feeBps, capUsd: max }));
  return Array.from({ length: points }, (_, i) => {
    const notional = (max * (i + 1)) / points;
    const alloc = allocateAcrossPools(pools, notional);
    const out = alloc.allocations.reduce((s, a) => s + a.outUsd, 0);
    return {
      notional,
      haircut: notional > 0 ? (1 - out / notional) * 100 : 0,
    };
  });
}

function capacityAt(curve: { notional: number; haircut: number }[], targetPct: number): number {
  const hit = curve.find((p) => p.haircut >= targetPct);
  if (!hit) return curve[curve.length - 1]?.notional ?? 0;
  const i = curve.indexOf(hit);
  const prev = curve[Math.max(0, i - 1)];
  if (!prev || hit.haircut === prev.haircut) return hit.notional;
  const t = (targetPct - prev.haircut) / (hit.haircut - prev.haircut);
  return prev.notional + (hit.notional - prev.notional) * t;
}

function CurveTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: { payload: { notional: number; haircut: number } }[];
}) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded border border-line2 bg-bg px-2.5 py-2 shadow-xl">
      <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">sell size</p>
      <p className="mt-0.5 font-mono text-[12px] num text-ink">{fmtUsdExact(p.notional)}</p>
      <p className="mt-1 font-mono text-[10px] text-amber">{p.haircut.toFixed(2)}% all-in haircut</p>
    </div>
  );
}

export function LiquidityMap({
  tokens,
  assumptions,
  initialToken,
}: {
  tokens: LiquidityToken[];
  assumptions: Assumptions;
  initialToken?: string;
}) {
  const [selected, setSelected] = useState(
    tokens.find((t) => t.mint === initialToken)?.mint ?? tokens[0]?.mint ?? "",
  );
  const token = tokens.find((t) => t.mint === selected) ?? tokens[0];
  const [horizon, setHorizon] = useState(1);
  const [size, setSize] = useState(() =>
    Math.min(token?.valueUsd ?? 250_000, 250_000),
  );

  const curve = useMemo(() => (token ? buildCurve(token) : []), [token]);
  const cap1 = useMemo(() => capacityAt(curve, 1), [curve]);
  const cap2 = useMemo(() => capacityAt(curve, 2), [curve]);
  const cap5 = useMemo(() => capacityAt(curve, 5), [curve]);

  const allocation = useMemo(() => {
    if (!token) return null;
    const pools = token.pools
      .filter((p) => p.depthUsd > 0 && p.medianHourlyVolumeUsd > 0)
      .map((p) => ({
        id: p.id,
        depthUsd: p.depthUsd,
        feeBps: p.feeBps + assumptions.priorityBps,
        capUsd: (assumptions.participationPct / 100) * p.medianHourlyVolumeUsd * 24 * horizon,
      }));
    const capacity = pools.reduce((s, p) => s + p.capUsd, 0);
    const target = Math.min(size, token.valueUsd, capacity > 0 ? capacity : size);
    const result = allocateAcrossPools(pools, target);
    const out = result.allocations.reduce((s, a) => s + a.outUsd, 0);
    return {
      target,
      capacity,
      out,
      haircut: target > 0 ? 1 - out / target : 0,
      fully: token.valueUsd <= capacity + 1e-6,
      allocations: result.allocations
        .filter((a) => a.notionalUsd > 0)
        .map((a) => ({ ...a, pool: token.pools.find((p) => p.id === a.poolId) })),
    };
  }, [token, horizon, size, assumptions.participationPct, assumptions.priorityBps]);

  if (!token) return null;
  const maxReserve = Math.max(...token.pools.map((p) => p.reserveUsd), 1);
  const topPool = [...token.pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {tokens.map((t) => (
          <button
            key={t.mint}
            type="button"
            onClick={() => {
              setSelected(t.mint);
              setSize(Math.min(t.valueUsd, 250_000));
            }}
            className={`flex h-8 items-center gap-2 rounded border px-2.5 font-mono text-[10px] transition-colors ${
              t.mint === token.mint
                ? "border-orange/45 bg-orange/10 text-orange"
                : "border-line bg-panel text-muted hover:border-line2"
            }`}
          >
            {t.symbol}
            <span className="text-[8px] opacity-60">{fmtUsd(t.valueUsd)}</span>
          </button>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <div className="space-y-4">
          <Panel className="p-4 sm:p-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-2xl leading-none tracking-[-0.04em]">{token.symbol}</h2>
                  <span className="pill">{token.category}</span>
                </div>
                <p className="mt-1.5 text-[11px] text-faint">{token.name} · {fmtAmount(token.amount)} tokens</p>
              </div>
              <div className="flex items-center gap-4">
                <div className="text-right">
                  <p className="label">Marked</p>
                  <p className="mt-1 font-mono text-[14px] num">{fmtUsdExact(token.valueUsd)}</p>
                </div>
                <Sparkline values={token.sparkline} width={90} height={28} tone="muted" />
              </div>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Own top pool", `${token.ownPoolSharePct.toFixed(1)}%`],
                ["Top-40 holders", token.top40HolderPct ? `${token.top40HolderPct.toFixed(1)}%` : "n/a"],
                ["Exit half", token.daysToExitHalf > 9000 ? ">30y" : `${token.daysToExitHalf.toFixed(1)}d`],
                ["Pools", String(token.pools.length)],
              ].map(([label, value]) => (
                <div key={label} className="rounded border border-line bg-bg/40 px-2.5 py-2">
                  <p className="label">{label}</p>
                  <p className="mt-1 font-mono text-[12px] num text-muted">{value}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <div>
                <p className="label">Impact curve · no participation cap</p>
                <p className="mt-1 text-[12px] text-muted">
                  All-in haircut for a sale up to {fmtUsd(token.valueUsd * 1.15)} across every pool.
                </p>
              </div>
              <div className="flex gap-1.5">
                {[
                  ["1%", cap1],
                  ["2%", cap2],
                  ["5%", cap5],
                ].map(([label, value]) => (
                  <span key={label as string} className="pill">
                    {label} · {fmtUsd(value as number)}
                  </span>
                ))}
              </div>
            </div>
            <div className="mt-4 h-[300px] w-full">
              <ResponsiveContainer>
                <LineChart data={curve} margin={{ top: 8, right: 12, bottom: 4, left: 0 }}>
                  <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="2 4" />
                  <XAxis
                    dataKey="notional"
                    tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
                    tickFormatter={(v: number) => fmtUsd(v, { compact: true })}
                    tickLine={false}
                    axisLine={{ stroke: "var(--line)" }}
                    minTickGap={24}
                  />
                  <YAxis
                    tick={{ fill: "var(--faint)", fontSize: 9, fontFamily: "var(--font-plex-mono)" }}
                    tickFormatter={(v: number) => `${v.toFixed(0)}%`}
                    tickLine={false}
                    axisLine={false}
                    width={40}
                  />
                  <Tooltip content={<CurveTooltip />} cursor={{ stroke: "var(--line2)" }} />
                  <ReferenceLine x={size} stroke="var(--orange)" strokeDasharray="4 4" label={{ value: "your size", fill: "var(--orange)", fontSize: 9 }} />
                  <Line type="monotone" dataKey="haircut" stroke="var(--orange)" strokeWidth={2} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-4 font-mono text-[9px] text-faint">
              <span className="flex items-center gap-1.5"><span className="h-px w-4 bg-orange" /> all-in haircut</span>
              <span>Model, not an executable quote. Jupiter comparison lives on the validation page.</span>
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="border-b border-line px-4 py-3">
              <p className="label">Pool depth</p>
              <p className="mt-0.5 text-[11px] text-muted">
                Bars are total reserve. The marker is the notional that reaches a 5% all-in haircut in that pool.
              </p>
            </div>
            <div className="divide-y divide-line">
              {token.pools.map((p) => {
                const cap5Pool = notionalAtHaircut(p.depthUsd, p.feeBps, 0.05);
                return (
                  <div key={p.id} className="px-4 py-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono text-[11px] text-ink">{p.name}</span>
                        <span className="pill">{p.dex}</span>
                        {p.clmm ? <span className="pill">CLMM</span> : null}
                        <span className={`pill ${p.method === "tape" ? "pill-green" : "pill-amber"}`}>
                          {p.method === "tape" ? `tape ${p.tradesUsed}` : "reserve"}
                        </span>
                      </div>
                      <div className="flex gap-4 font-mono text-[10px] text-faint">
                        <span>fee {(p.feeBps / 100).toFixed(2)}%</span>
                        <span>vol24 {fmtUsd(p.volume24hUsd)}</span>
                        <span>{p.volumeBasis === "median" ? "median/hr" : "mean/hr"} {fmtUsd(p.medianHourlyVolumeUsd)}</span>
                        <span className="text-muted">reserve {fmtUsd(p.reserveUsd)}</span>
                      </div>
                    </div>
                    <div className="relative mt-2">
                      <MiniBar value={p.reserveUsd} max={maxReserve} tone="pale" height={7} />
                      <div
                        className="absolute top-1/2 h-3 w-px -translate-y-1/2 bg-orange"
                        style={{ left: `${Math.min(100, (cap5Pool / maxReserve) * 100)}%` }}
                        title={`5% haircut capacity: ${fmtUsd(cap5Pool)}`}
                      />
                    </div>
                    <div className="mt-1 flex justify-between font-mono text-[9px] text-faint">
                      <span>depth {fmtUsd(p.depthUsd)}</span>
                      <span className="text-orange">5% cap {fmtUsd(cap5Pool)}</span>
                    </div>
                  </div>
                );
              })}
            </div>
          </Panel>
        </div>

        <aside className="space-y-3">
          <Panel className="p-4">
            <div className="flex items-center justify-between">
              <p className="label">Route a sale</p>
              <Info className="size-3.5 text-faint" />
            </div>
            <label className="mt-3 block">
              <span className="label">Notional</span>
              <div className="relative mt-1.5">
                <span className="absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-[11px] text-faint">$</span>
                <input
                  type="number"
                  min={1}
                  step={10_000}
                  value={Math.round(size)}
                  onChange={(e) => setSize(Math.max(1, Number(e.target.value)))}
                  className="input pl-6"
                />
              </div>
            </label>
            <div className="mt-3">
              <p className="label">Horizon</p>
              <div className="mt-1.5 grid grid-cols-4 gap-1">
                {[1, 3, 7, 30].map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setHorizon(d)}
                    className={`h-7 rounded border font-mono text-[10px] ${
                      horizon === d
                        ? "border-orange/45 bg-orange/10 text-orange"
                        : "border-line bg-panel2 text-muted hover:border-line2"
                    }`}
                  >
                    {d}d
                  </button>
                ))}
              </div>
            </div>

            {allocation ? (
              <>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <div className="rounded border border-line bg-bg/40 p-2.5">
                    <p className="label">Sold</p>
                    <p className="mt-1 font-mono text-[12px] num">{fmtUsd(allocation.target)}</p>
                  </div>
                  <div className="rounded border border-line bg-bg/40 p-2.5">
                    <p className="label">Realizable</p>
                    <p className="mt-1 font-mono text-[12px] num text-orange">{fmtUsd(allocation.out)}</p>
                  </div>
                  <div className="rounded border border-line bg-bg/40 p-2.5">
                    <p className="label">Haircut</p>
                    <p className={`mt-1 font-mono text-[12px] num ${allocation.haircut > 0.05 ? "text-amber" : "text-green"}`}>
                      {fmtPctRaw(allocation.haircut * 100, 2)}
                    </p>
                  </div>
                  <div className="rounded border border-line bg-bg/40 p-2.5">
                    <p className="label">Capacity</p>
                    <p className={`mt-1 font-mono text-[12px] num ${allocation.fully ? "text-green" : "text-amber"}`}>
                      {allocation.fully ? "full" : fmtUsd(allocation.capacity)}
                    </p>
                  </div>
                </div>

                <div className="mt-4 space-y-2">
                  {allocation.allocations.map((a) => {
                    const pct = allocation.target > 0 ? a.notionalUsd / allocation.target : 0;
                    return (
                      <div key={a.poolId}>
                        <div className="flex items-center justify-between gap-2 font-mono text-[9px]">
                          <span className="truncate text-muted">{a.pool?.name ?? a.poolId}</span>
                          <span className="shrink-0 text-ink">{fmtUsd(a.notionalUsd)}</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-line">
                          <div className="h-full bg-orange" style={{ width: `${pct * 100}%` }} />
                        </div>
                        <div className="mt-0.5 flex justify-between font-mono text-[8px] text-faint">
                          <span>impact {a.impactBps.toFixed(0)} bps · fee {(a.feeBps - assumptions.priorityBps).toFixed(0)} bps</span>
                          <span>out {fmtUsd(a.outUsd)}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            ) : null}

            <p className="mt-4 text-[9px] leading-relaxed text-faint">
              Water-filling equalises the marginal net price across pools subject to the{" "}
              {assumptions.participationPct}% participation cap. Caps are not pool reserves.
            </p>
          </Panel>

          <Panel className="p-4">
            <p className="label">Exit speed</p>
            <p className="mt-3 font-display text-3xl leading-none tracking-[-0.05em] num text-orange">
              {token.daysToExitHalf > 9000 ? ">30y" : `${token.daysToExitHalf.toFixed(1)}d`}
            </p>
            <p className="mt-1.5 text-[11px] leading-relaxed text-muted">
              to exit 50% of {token.symbol} at {assumptions.participationPct}% of hourly
              volume. Full position:{" "}
              {token.daysToExitHalf > 9000 ? ">30y" : `${(token.daysToExitHalf * 2).toFixed(1)}d`}.
            </p>
            <div className="mt-4 border-t border-line pt-3">
              <p className="label">Top pool</p>
              <p className="mt-1 font-mono text-[11px] text-muted">{topPool?.name ?? "—"}</p>
              <p className="mt-1 font-mono text-[9px] text-faint">
                position = {token.ownPoolSharePct.toFixed(1)}% of {fmtUsd(topPool?.reserveUsd ?? 0)} reserve
              </p>
            </div>
          </Panel>

          <Panel className="p-4">
            <p className="label">How to read this</p>
            <p className="mt-2 text-[11px] leading-relaxed text-muted">
              The curve is the market. The route is your policy. A size above the participation
              cap is not exitable in this horizon, even if the pool technically has the tokens.
            </p>
            <a
              href="/methodology#model"
              className="mt-3 flex items-center gap-1 font-mono text-[9px] text-orange hover:underline"
            >
              methodology <ArrowUpRight className="size-3" />
            </a>
          </Panel>
        </aside>
      </div>
    </div>
  );
}
