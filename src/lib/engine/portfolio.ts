import type {
  Assumptions,
  ConcentrationResult,
  ExitLeg,
  Holding,
  HorizonExit,
  PoolSnapshot,
  RiskReport,
  RunwayFanPoint,
  RunwayResult,
  StressModel,
  StressShocks,
  TokenExit,
  TokenSnapshot,
  TreasurySnapshot,
  VarContribution,
  VarResult,
  Verdict,
  VerdictRule,
  WaterfallStep,
} from "@/lib/types";
import {
  allocateAcrossPools,
  netOut,
  priceImpact,
  type AllocationPool,
} from "./amm";
import { mulberry32, quantile } from "./calibrate";

export const HORIZONS = [1, 3, 7, 30] as const;
const RUNWAY_CAP = 36;
const INF_DAYS = 9_999;

const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
const mean = (xs: number[]) => (xs.length ? sum(xs) / xs.length : 0);

function stdev(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = mean(xs);
  return Math.sqrt(sum(xs.map((x) => (x - m) ** 2)) / (xs.length - 1));
}

function covariance(xs: number[], ys: number[]): number {
  const n = Math.min(xs.length, ys.length);
  if (n < 2) return 0;
  const mx = mean(xs.slice(-n));
  const my = mean(ys.slice(-n));
  let s = 0;
  for (let i = 0; i < n; i++) s += (xs[xs.length - n + i] - mx) * (ys[ys.length - n + i] - my);
  return s / (n - 1);
}

function clamp(x: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, x));
}

function dayKey(ts: number): number {
  return Math.floor(ts / 86_400) * 86_400;
}

export function horizonKey(days: number): string {
  return String(days);
}

/* --------------------------------- exits --------------------------------- */

function stableExit(holding: Holding): HorizonExit {
  const value = holding.valueUsd;
  const feeBps = 2;
  const feeUsd = value * (feeBps / 10_000);
  const out = value - feeUsd;
  const leg: ExitLeg = {
    tokenMint: holding.mint,
    symbol: holding.symbol,
    poolId: "stable-par",
    poolName: "Stablecoin at par",
    dex: "stable",
    notionalUsd: value,
    capUsd: value,
    capped: false,
    impactBps: 0,
    feeBps,
    priorityBps: 0,
    outUsd: out,
  };
  return {
    horizonDays: 30,
    requestedUsd: value,
    capacityUsd: value,
    realizableUsd: out,
    haircutUsd: value - out,
    haircutPct: feeBps / 10_000,
    impactUsd: 0,
    feeUsd,
    priorityUsd: 0,
    fixedUsd: 0,
    fullyExitable: true,
    legs: value > 0 ? [leg] : [],
    tokenCapacity: { [holding.mint]: value },
  };
}

function tokenExit(
  holding: Holding,
  horizonDays: number,
  assumptions: Assumptions,
): HorizonExit {
  if (holding.token.category === "stable") {
    return { ...stableExit(holding), horizonDays };
  }

  const participation = clamp(assumptions.participationPct, 0, 100) / 100;
  const priorityBps = Math.max(0, assumptions.priorityBps);
  const pools = holding.token.pools.filter((p) => p.depthUsd > 0 && p.medianHourlyVolumeUsd > 0);
  const allocationPools: AllocationPool[] = pools.map((p) => ({
    id: p.id,
    depthUsd: p.depthUsd,
    feeBps: p.feeBps + priorityBps,
    capUsd: participation * p.medianHourlyVolumeUsd * 24 * horizonDays,
  }));
  const capacity = sum(allocationPools.map((p) => p.capUsd));
  const target = Math.min(holding.valueUsd, capacity);
  const result = allocateAcrossPools(allocationPools, target);
  const byId = new Map(pools.map((p) => [p.id, p]));

  const legs: ExitLeg[] = result.allocations
    .filter((a) => a.notionalUsd > 1e-6)
    .map((a) => {
      const pool = byId.get(a.poolId)!;
      const feeUsd = a.notionalUsd * (pool.feeBps / 10_000);
      const priorityUsd = a.notionalUsd * (priorityBps / 10_000);
      const impactUsd = Math.max(
        0,
        a.notionalUsd - a.outUsd - feeUsd - priorityUsd,
      );
      return {
        tokenMint: holding.mint,
        symbol: holding.symbol,
        poolId: pool.id,
        poolName: pool.name,
        dex: pool.dex,
        notionalUsd: a.notionalUsd,
        capUsd: a.capUsd,
        capped: a.capped,
        impactBps: a.notionalUsd > 0 ? (impactUsd / a.notionalUsd) * 10_000 : 0,
        feeBps: pool.feeBps,
        priorityBps,
        outUsd: a.outUsd,
      };
    });

  const sold = sum(legs.map((l) => l.notionalUsd));
  const out = sum(legs.map((l) => l.outUsd));
  const fixedUsd = sold > 0 ? assumptions.fixedTxCostUsd : 0;
  const realizable = Math.max(0, out - fixedUsd);
  const feeUsd = sum(legs.map((l) => l.notionalUsd * (l.feeBps / 10_000)));
  const priorityUsd = sum(legs.map((l) => l.notionalUsd * (l.priorityBps / 10_000)));
  const impactUsd = Math.max(0, sold - out - feeUsd - priorityUsd);
  const haircut = sold - realizable;

  return {
    horizonDays,
    requestedUsd: holding.valueUsd,
    capacityUsd: capacity,
    realizableUsd: realizable,
    haircutUsd: haircut,
    haircutPct: sold > 0 ? haircut / sold : 0,
    impactUsd,
    feeUsd,
    priorityUsd,
    fixedUsd,
    fullyExitable: holding.valueUsd <= capacity + 1e-6,
    legs,
    tokenCapacity: { [holding.mint]: capacity },
  };
}

function aggregateExit(
  tokenExits: TokenExit[],
  horizonDays: number,
  markedUsd: number,
): HorizonExit {
  const legs: ExitLeg[] = [];
  let capacity = 0;
  let realizable = 0;
  let impact = 0;
  let fee = 0;
  let priority = 0;
  let fixed = 0;
  let fully = true;
  const tokenCapacity: Record<string, number> = {};
  for (const t of tokenExits) {
    const e = t.exits[horizonKey(horizonDays)];
    if (!e) continue;
    legs.push(...e.legs);
    capacity += e.capacityUsd;
    realizable += e.realizableUsd;
    impact += e.impactUsd;
    fee += e.feeUsd;
    priority += e.priorityUsd;
    fixed += e.fixedUsd;
    fully = fully && e.fullyExitable;
    tokenCapacity[t.mint] = e.capacityUsd;
  }
  const haircut = capacity - realizable;
  return {
    horizonDays,
    requestedUsd: markedUsd,
    capacityUsd: capacity,
    realizableUsd: realizable,
    haircutUsd: haircut,
    haircutPct: capacity > 0 ? haircut / capacity : 0,
    impactUsd: impact,
    feeUsd: fee,
    priorityUsd: priority,
    fixedUsd: fixed,
    fullyExitable: fully,
    legs,
    tokenCapacity,
  };
}

/* ------------------------------ concentration ----------------------------- */

function concentration(treasuries: TokenExit[], markedUsd: number): ConcentrationResult {
  const weights = treasuries.map((t) => (markedUsd > 0 ? t.valueUsd / markedUsd : 0));
  const hhi = sum(weights.map((w) => w * w));
  const sorted = [...treasuries].sort((a, b) => b.valueUsd - a.valueUsd);
  const top = sorted[0];
  const longtail = sorted.find((t) => t.category === "longtail");
  const top40Token =
    longtail ??
    sorted.find((t) => t.category !== "stable" && t.category !== "sol") ??
    top;
  return {
    hhi,
    effectiveN: hhi > 0 ? 1 / hhi : 0,
    topTokenPct: top ? top.weightPct : 0,
    topTokenSymbol: top?.symbol ?? "—",
    topLongtailPct: longtail?.weightPct ?? 0,
    topLongtailSymbol: longtail?.symbol ?? "—",
    topPoolSharePct: longtail?.ownPoolSharePct ?? 0,
    topPoolTokenSymbol: longtail?.symbol ?? "—",
    top40HolderPct: top40Token?.top40HolderPct ?? 0,
    top40TokenSymbol: top40Token?.symbol ?? "—",
    top40Known:
      top40Token?.top40HolderPct !== undefined &&
      top40Token?.category !== "stable" &&
      top40Token?.category !== "sol",
  };
}

/* ---------------------------------- VaR ---------------------------------- */

function dailyCloses(token: TokenSnapshot): Map<number, number> {
  const map = new Map<number, number>();
  for (const c of token.candles) {
    if (!(c.c > 0)) continue;
    map.set(dayKey(c.t), c.c);
  }
  return map;
}

function alignedReturns(
  holdings: Holding[],
  days = 91,
): { days: number[]; returns: Record<string, number[]> } {
  const maps = holdings.map((h) => ({ mint: h.mint, map: dailyCloses(h.token) }));
  const allDays = new Set<number>();
  for (const m of maps) for (const d of m.map.keys()) allDays.add(d);
  const sorted = [...allDays].sort((a, b) => a - b).slice(-days);
  if (sorted.length < 2) return { days: [], returns: {} };

  const returns: Record<string, number[]> = {};
  for (const h of holdings) {
    if (h.token.category === "stable") {
      returns[h.mint] = sorted.slice(1).map(() => 0);
      continue;
    }
    const map = maps.find((m) => m.mint === h.mint)?.map ?? new Map();
    let last = 0;
    const series: number[] = [];
    for (const d of sorted) {
      if (map.has(d)) last = map.get(d)!;
      series.push(last);
    }
    returns[h.mint] = series.slice(1).map((p, i) => {
      const prev = series[i];
      return prev > 0 ? p / prev - 1 : 0;
    });
  }
  return { days: sorted.slice(1), returns };
}

function computeVar(holdings: Holding[], markedUsd: number, confidence = 0.95): VarResult {
  const { days, returns } = alignedReturns(holdings, 91);
  const n = days.length;
  const weights = new Map(
    holdings.map((h) => [h.mint, markedUsd > 0 ? h.valueUsd / markedUsd : 0]),
  );
  const portfolioReturns = Array.from({ length: n }, (_, i) =>
    sum(holdings.map((h) => (weights.get(h.mint) ?? 0) * (returns[h.mint]?.[i] ?? 0))),
  );

  if (n < 10) {
    return {
      windowDays: n,
      observations: n,
      confidence,
      var95Pct: 0,
      cvar95Pct: 0,
      var95Usd: 0,
      cvar95Usd: 0,
      worst7dPct: 0,
      worst7dUsd: 0,
      volAnnualPct: 0,
      contributions: holdings.map((h) => ({
        symbol: h.symbol,
        mint: h.mint,
        weightPct: (weights.get(h.mint) ?? 0) * 100,
        beta: 0,
        componentUsd: 0,
        componentPct: 0,
        standalonePct: 0,
      })),
      series: [],
    };
  }

  const q = 1 - confidence;
  const varPct = Math.max(0, -quantile(portfolioReturns, q));
  const tail = portfolioReturns.filter((r) => r <= quantile(portfolioReturns, q));
  const cvarPct = Math.max(varPct, tail.length ? -mean(tail) : varPct);

  let worst7 = Number.POSITIVE_INFINITY;
  for (let i = 0; i + 7 <= portfolioReturns.length; i++) {
    const window = portfolioReturns.slice(i, i + 7);
    const cumulative = window.reduce((acc, r) => acc * (1 + r), 1) - 1;
    worst7 = Math.min(worst7, cumulative);
  }
  if (!Number.isFinite(worst7)) worst7 = 0;

  const varP = sum(portfolioReturns.map((r) => (r - mean(portfolioReturns)) ** 2)) /
    Math.max(1, portfolioReturns.length - 1);
  const contributions: VarContribution[] = holdings.map((h) => {
    const r = returns[h.mint] ?? [];
    const beta = varP > 0 ? covariance(r, portfolioReturns) / varP : 0;
    const w = weights.get(h.mint) ?? 0;
    const component = w * beta * varPct * markedUsd;
    return {
      symbol: h.symbol,
      mint: h.mint,
      weightPct: w * 100,
      beta,
      componentUsd: component,
      componentPct: varPct > 0 && markedUsd > 0 ? (component / (varPct * markedUsd)) * 100 : 0,
      standalonePct: Math.max(0, -quantile(r, q)),
    };
  });

  let value = 100;
  let peak = 100;
  const series = portfolioReturns.map((r, i) => {
    value *= 1 + r;
    peak = Math.max(peak, value);
    return {
      t: days[i] * 1000,
      value,
      drawdown: peak > 0 ? (value / peak - 1) * 100 : 0,
    };
  });

  return {
    windowDays: n,
    observations: n,
    confidence,
    var95Pct: varPct,
    cvar95Pct: cvarPct,
    var95Usd: varPct * markedUsd,
    cvar95Usd: cvarPct * markedUsd,
    worst7dPct: worst7,
    worst7dUsd: worst7 * markedUsd,
    volAnnualPct: stdev(portfolioReturns) * Math.sqrt(365),
    contributions,
    series,
  };
}

/* --------------------------------- runway -------------------------------- */

type LiquidationPoint = { notionalUsd: number; netUsd: number };

function liquidationCurve(
  holdings: Holding[],
  assumptions: Assumptions,
): { points: LiquidationPoint[]; initialRisky: number } {
  const risky = holdings.filter(
    (h) => h.token.category !== "stable" && h.valueUsd > 0,
  );
  const initialRisky = sum(risky.map((h) => h.valueUsd));
  if (!(initialRisky > 0)) return { points: [{ notionalUsd: 0, netUsd: 0 }], initialRisky: 0 };

  const participation = clamp(assumptions.participationPct, 0, 100) / 100;
  const pools: AllocationPool[] = [];
  for (const h of risky) {
    const tokenCapacity = sum(
      h.token.pools.map((p) => participation * p.medianHourlyVolumeUsd * 24 * 30),
    );
    const scale = tokenCapacity > 0 ? Math.min(1, h.valueUsd / tokenCapacity) : 0;
    for (const p of h.token.pools) {
      const cap = participation * p.medianHourlyVolumeUsd * 24 * 30 * scale;
      if (cap > 0 && p.depthUsd > 0) {
        pools.push({
          id: `${h.mint}:${p.id}`,
          depthUsd: p.depthUsd,
          feeBps: p.feeBps + assumptions.priorityBps,
          capUsd: cap,
        });
      }
    }
  }

  // The curve is a monthly flow: the 30-day participation cap resets each
  // month. It is capped by the position, not by a lifetime capacity.
  const maxNotional = Math.min(sum(pools.map((p) => p.capUsd)), initialRisky);
  const points: LiquidationPoint[] = [{ notionalUsd: 0, netUsd: 0 }];
  for (let i = 1; i <= 60; i++) {
    const target = (maxNotional * i) / 60;
    const alloc = allocateAcrossPools(pools, target);
    points.push({
      notionalUsd: sum(alloc.allocations.map((a) => a.notionalUsd)),
      netUsd: sum(alloc.allocations.map((a) => a.outUsd)),
    });
  }
  return { points, initialRisky };
}

function netForNotional(curve: LiquidationPoint[], notional: number): number {
  if (notional <= 0) return 0;
  const last = curve[curve.length - 1];
  if (notional >= last.notionalUsd) return last.netUsd;
  for (let i = 1; i < curve.length; i++) {
    if (curve[i].notionalUsd >= notional) {
      const a = curve[i - 1];
      const b = curve[i];
      const span = b.notionalUsd - a.notionalUsd;
      const t = span > 0 ? (notional - a.notionalUsd) / span : 0;
      return a.netUsd + (b.netUsd - a.netUsd) * t;
    }
  }
  return last.netUsd;
}

function saleForNeed(
  curve: LiquidationPoint[],
  needUsd: number,
  currentRisky: number,
): { notionalUsd: number; netUsd: number; soldAll: boolean } {
  if (!(needUsd > 0) || !(currentRisky > 0)) {
    return { notionalUsd: 0, netUsd: 0, soldAll: false };
  }
  const monthlyMax = Math.min(currentRisky, curve[curve.length - 1]?.notionalUsd ?? 0);
  const maxNet = netForNotional(curve, monthlyMax);
  if (maxNet <= needUsd) {
    return { notionalUsd: monthlyMax, netUsd: maxNet, soldAll: monthlyMax >= currentRisky - 1e-6 };
  }
  let lo = 0;
  let hi = monthlyMax;
  for (let i = 0; i < 60; i++) {
    const mid = (lo + hi) / 2;
    if (netForNotional(curve, mid) >= needUsd) hi = mid;
    else lo = mid;
  }
  const notional = (lo + hi) / 2;
  return {
    notionalUsd: notional,
    netUsd: netForNotional(curve, notional),
    soldAll: notional >= currentRisky - 1e-6,
  };
}

function deterministicRunway(
  curve: LiquidationPoint[],
  initialRisky: number,
  stableUsd: number,
  burnUsd: number,
): number {
  if (!(burnUsd > 0)) return RUNWAY_CAP;
  let cash = stableUsd;
  let risky = initialRisky;
  for (let month = 1; month <= RUNWAY_CAP; month++) {
    if (cash >= burnUsd) {
      cash -= burnUsd;
      continue;
    }
    const need = burnUsd - cash;
    const sale = saleForNeed(curve, need, risky);
    if (sale.netUsd + 1e-6 < need) {
      return Math.min(RUNWAY_CAP, month - 1 + cash / burnUsd);
    }
    cash = 0;
    risky = Math.max(0, risky - sale.notionalUsd);
  }
  return RUNWAY_CAP;
}

function bootstrapRunway(
  curve: LiquidationPoint[],
  initialRisky: number,
  stableUsd: number,
  burnUsd: number,
  holdings: Holding[],
  paths: number,
): { p10: number; p50: number; p90: number; fan: RunwayFanPoint[]; paths: number } {
  const risky = holdings.filter(
    (h) => h.token.category !== "stable" && h.valueUsd > 0,
  );
  const initialValues = risky.map((h) => h.valueUsd);
  const { returns } = alignedReturns(holdings, 91);
  const n = Math.max(1, returns[risky[0]?.mint ?? ""]?.length ?? 0);
  const block = 5;
  const starts = Math.max(1, n - block);
  const rng = mulberry32(0xe717a1);
  const months: number[] = [];
  const fanRaw: number[][] = Array.from({ length: RUNWAY_CAP + 1 }, () => []);

  dict: for (let p = 0; p < paths; p++) {
    const values = [...initialValues];
    let cash = stableUsd;
    let runway = RUNWAY_CAP;

    for (let month = 1; month <= RUNWAY_CAP; month++) {
      // 30 daily draws in six 5-day blocks, preserving cross-token correlation.
      for (let b = 0; b < 6; b++) {
        const start = Math.floor(rng() * starts);
        for (let d = 0; d < block; d++) {
          const idx = start + d;
          for (let t = 0; t < risky.length; t++) {
            const r = returns[risky[t].mint]?.[idx] ?? 0;
            values[t] *= 1 + clamp(r, -0.95, 2);
          }
        }
      }
      let riskyValue = sum(values);
      if (!(burnUsd > 0)) {
        runway = RUNWAY_CAP;
        break;
      }
      if (cash >= burnUsd) {
        cash -= burnUsd;
      } else {
        const need = burnUsd - cash;
        const sale = saleForNeed(curve, need, riskyValue);
        if (sale.netUsd + 1e-6 < need) {
          runway = Math.min(RUNWAY_CAP, month - 1 + cash / burnUsd);
          fanRaw[month].push(cash + riskyValue);
          months.push(runway);
          continue dict;
        }
        cash = 0;
        const soldFraction = riskyValue > 0 ? clamp(sale.notionalUsd / riskyValue, 0, 1) : 0;
        for (let t = 0; t < values.length; t++) values[t] *= 1 - soldFraction;
        riskyValue = sum(values);
      }
      fanRaw[month].push(cash + riskyValue);
    }
    months.push(runway);
  }

  const sorted = [...months].sort((a, b) => a - b);
  const fan: RunwayFanPoint[] = [];
  for (let m = 0; m <= RUNWAY_CAP; m++) {
    if (!fanRaw[m].length) continue;
    fan.push({
      month: m,
      p10: quantile(fanRaw[m], 0.1),
      p50: quantile(fanRaw[m], 0.5),
      p90: quantile(fanRaw[m], 0.9),
    });
  }
  return {
    p10: quantile(sorted, 0.1),
    p50: quantile(sorted, 0.5),
    p90: quantile(sorted, 0.9),
    fan,
    paths,
  };
}

function computeRunway(
  holdings: Holding[],
  burnUsd: number,
  paths: number,
  assumptions: Assumptions,
): RunwayResult {
  const stableUsd = sum(
    holdings.filter((h) => h.token.category === "stable").map((h) => h.valueUsd),
  );
  const riskyUsd = sum(
    holdings.filter((h) => h.token.category !== "stable").map((h) => h.valueUsd),
  );
  const { points, initialRisky } = liquidationCurve(holdings, assumptions);
  const deterministic = deterministicRunway(points, initialRisky, stableUsd, burnUsd);
  const boot = bootstrapRunway(points, initialRisky, stableUsd, burnUsd, holdings, paths);
  return {
    burnUsd,
    stableUsd,
    riskyUsd,
    monthsP10: boot.p10,
    monthsP50: boot.p50,
    monthsP90: boot.p90,
    monthsDeterministic: deterministic,
    fan: boot.fan,
    paths: boot.paths,
    note: `Historical daily closes; 5-day block bootstrap; ${paths.toLocaleString()} paths; 36-month cap.`,
  };
}

export const DEFAULT_ASSUMPTIONS: Assumptions = {
  participationPct: 5,
  priorityBps: 5,
  fixedTxCostUsd: 0.05,
  varConfidence: 0.95,
  bootstrapPaths: 3000,
  bootstrapBlockDays: 5,
  runwayMonths: 36,
};

/* --------------------------------- verdict -------------------------------- */

function verdictFor(
  realizable7d: number,
  burnUsd: number,
  concentration: ConcentrationResult,
  varPct: number,
  validationErrorBps: number | null,
): Verdict {
  const rules: VerdictRule[] = [
    {
      id: "liquidity-1m",
      level: "red",
      pass: realizable7d >= burnUsd,
      available: true,
      label: "7-day exit covers one month of burn",
      detail: `$${Math.round(realizable7d).toLocaleString()} exitable in 7d vs $${Math.round(burnUsd).toLocaleString()} monthly burn.`,
      inputs: { realizable7d, burnUsd },
    },
    {
      id: "concentration",
      level: "red",
      pass: !(concentration.topLongtailPct > 50 && concentration.topPoolSharePct > 25),
      available: concentration.topLongtailSymbol !== "—",
      label: "Largest long-tail token below 50% and 25% of its main pool",
      detail:
        concentration.topLongtailSymbol === "—"
          ? "No long-tail token in the treasury."
          : `${concentration.topLongtailSymbol} is ${concentration.topLongtailPct.toFixed(1)}% of the treasury; own pool share ${concentration.topPoolSharePct.toFixed(1)}%.`,
      inputs: {
        topLongtailPct: concentration.topLongtailPct,
        ownPoolSharePct: concentration.topPoolSharePct,
      },
    },
    {
      id: "var",
      level: "red",
      pass: varPct <= 0.05,
      available: true,
      label: "1-day VaR95 at or below 5% of the treasury",
      detail: `Historical 1-day VaR95 is ${(varPct * 100).toFixed(1)}% of marked value.`,
      inputs: { var95Pct: varPct },
    },
    {
      id: "liquidity-3m",
      level: "amber",
      pass: realizable7d >= 3 * burnUsd,
      available: true,
      label: "7-day exit covers three months of burn",
      detail: `$${Math.round(realizable7d).toLocaleString()} exitable in 7d vs $${Math.round(3 * burnUsd).toLocaleString()} for three months.`,
      inputs: { realizable7d, threeMonthBurn: 3 * burnUsd },
    },
    {
      id: "holders",
      level: "amber",
      pass:
        !concentration.top40Known ||
        concentration.top40HolderPct <= 60 ||
        concentration.top40TokenSymbol === "—",
      available: concentration.top40Known,
      label: "Top-40 holders below 60%",
      detail: concentration.top40Known
        ? `${concentration.top40TokenSymbol} top-40 holders own ${concentration.top40HolderPct.toFixed(1)}%.`
        : "No holder data for the largest long-tail token.",
      inputs: { top40HolderPct: concentration.top40HolderPct },
    },
    {
      id: "jupiter",
      level: "amber",
      pass: validationErrorBps === null || validationErrorBps <= 100,
      available: validationErrorBps !== null,
      label: "Model vs Jupiter error within 100 bps",
      detail:
        validationErrorBps === null
          ? "No Jupiter cross-check available for this treasury."
          : `Policy-size median absolute error is ${validationErrorBps.toFixed(0)} bps.`,
      inputs: { medianAbsErrorBps: validationErrorBps ?? -1 },
    },
  ];

  const failedRed = rules.find((r) => r.level === "red" && !r.pass);
  const failedAmber = rules.find((r) => r.level === "amber" && !r.pass);
  const level = failedRed ? "red" : failedAmber ? "amber" : "green";
  const headline = failedRed
    ? failedRed.id === "concentration"
      ? `${failedRed.detail} That is the position the market cannot absorb.`
      : failedRed.id === "var"
        ? `A single bad day can take ${(varPct * 100).toFixed(1)}% off the treasury.`
        : `Seven-day exit ($${Math.round(realizable7d / 1e6)}M) does not cover one month of burn.`
    : failedAmber
      ? failedAmber.id === "holders"
        ? "The exit works, but holder concentration makes the queue fragile."
        : failedAmber.id === "jupiter"
          ? "The model is outside its 100 bps validation band at policy sizes."
          : "Exit works, but not with three months of buffer."
      : "Liquid, diversified, and inside the validation band.";

  return { level, headline, rules };
}

/* --------------------------------- public -------------------------------- */

export function computeRisk(
  treasury: TreasurySnapshot,
  assumptions: Assumptions = treasury.assumptions,
  validationErrorBps: number | null = null,
): RiskReport {
  const markedUsd = sum(treasury.holdings.map((h) => h.valueUsd));
  const tokenExits: TokenExit[] = treasury.holdings.map((h) => {
    const exits: Record<string, HorizonExit> = {};
    for (const d of HORIZONS) exits[horizonKey(d)] = tokenExit(h, d, assumptions);
    const dailyCapacity =
      h.token.category === "stable"
        ? h.valueUsd
        : sum(
            h.token.pools.map(
              (p) => (assumptions.participationPct / 100) * p.medianHourlyVolumeUsd * 24,
            ),
          );
    const daysToExitHalf = dailyCapacity > 0 ? h.valueUsd / 2 / dailyCapacity : INF_DAYS;
    const daysToExitFull = dailyCapacity > 0 ? h.valueUsd / dailyCapacity : INF_DAYS;
    const topPool = [...h.token.pools].sort((a, b) => b.reserveUsd - a.reserveUsd)[0];
    const flags: string[] = [];
    if (h.token.category !== "stable" && h.token.pools.every((p) => p.calibration.method === "reserve")) {
      flags.push("Depth from reserve fallback");
    }
    if (topPool && h.valueUsd / topPool.reserveUsd > 0.25) {
      flags.push(`${(h.valueUsd / topPool.reserveUsd * 100).toFixed(0)}% of top pool`);
    }
    if (h.token.priceTriangle.maxDivergencePct > 2) flags.push("Price triangle divergence");
    return {
      mint: h.mint,
      symbol: h.symbol,
      name: h.name,
      valueUsd: h.valueUsd,
      priceUsd: h.priceUsd,
      amount: h.amount,
      weightPct: markedUsd > 0 ? (h.valueUsd / markedUsd) * 100 : 0,
      category: h.token.category,
      ownPoolSharePct: topPool && topPool.reserveUsd > 0 ? (h.valueUsd / topPool.reserveUsd) * 100 : 0,
      topPoolName: topPool?.name ?? "—",
      topPoolReserveUsd: topPool?.reserveUsd ?? 0,
      marketCapUsd: h.token.marketCapUsd,
      top40HolderPct: h.token.top40HolderPct,
      top10HolderPct: h.token.top10HolderPct,
      sparkline: h.token.candles.slice(-30).map((c) => c.c),
      exits,
      daysToExitHalf,
      daysToExitFull,
      flags,
    };
  });

  const realizable: Record<string, HorizonExit> = {};
  for (const d of HORIZONS) {
    realizable[horizonKey(d)] = aggregateExit(tokenExits, d, markedUsd);
  }

  const conc = concentration(tokenExits, markedUsd);
  const varResult = computeVar(treasury.holdings, markedUsd, assumptions.varConfidence);
  const runway = computeRunway(
    treasury.holdings,
    treasury.burnUsd,
    Math.max(500, Math.min(10_000, assumptions.bootstrapPaths)),
    assumptions,
  );
  const verdict = verdictFor(
    realizable["7"].realizableUsd,
    treasury.burnUsd,
    conc,
    varResult.var95Pct,
    validationErrorBps,
  );

  const oneDay = realizable["1"];
  const notExitable = Math.max(0, markedUsd - oneDay.capacityUsd);
  const waterfall: WaterfallStep[] = [
    { key: "marked", label: "Marked value", value: markedUsd, kind: "start", note: "Sum of holdings at CoinGecko prices." },
    { key: "not-exitable", label: "Not exitable in 1d", value: -notExitable, kind: "negative", note: "Position above the 5% participation cap." },
    { key: "impact", label: "Price impact", value: -oneDay.impactUsd, kind: "negative", note: "Cost of selling into the pools." },
    { key: "fees", label: "Pool fees", value: -oneDay.feeUsd, kind: "negative", note: "Stated pool fee tiers." },
    { key: "priority", label: "Priority + tx", value: -(oneDay.priorityUsd + oneDay.fixedUsd), kind: "negative", note: "5 bps priority, $0.05 fixed per token." },
    { key: "realizable", label: "Realizable in 1d", value: oneDay.realizableUsd, kind: "end", note: "What the treasury can actually raise today." },
  ];

  const warnings = [...treasury.warnings];
  const fallbacks = tokenExits.filter((t) =>
    t.category !== "stable" && t.flags.includes("Depth from reserve fallback"),
  );
  if (fallbacks.length) {
    warnings.push(
      `Reserve fallback used for ${fallbacks.map((t) => t.symbol).join(", ")}. The tape was too thin for a calibrated depth.`,
    );
  }
  const divergences = tokenExits.filter((t) =>
    t.flags.includes("Price triangle divergence"),
  );
  if (divergences.length) {
    warnings.push(`Price triangle divergence above 2% for ${divergences.map((t) => t.symbol).join(", ")}.`);
  }
  const capped = tokenExits.filter((t) => !t.exits["30"].fullyExitable);
  if (capped.length) {
    warnings.push(
      `Not fully exitable within 30 days at ${assumptions.participationPct}% participation: ${capped.map((t) => t.symbol).join(", ")}.`,
    );
  }
  if (treasury.other && treasury.other.valueUsd > 0) {
    warnings.push(`$${Math.round(treasury.other.valueUsd).toLocaleString()} of dust/unmodeled holdings excluded.`);
  }

  return {
    treasuryId: treasury.id,
    generatedAt: new Date().toISOString(),
    assumptions,
    markedUsd,
    realizable,
    tokens: tokenExits,
    concentration: conc,
    var: varResult,
    runway,
    verdict,
    waterfall,
    daysToExitAll: Math.max(...tokenExits.map((t) => t.daysToExitFull), 0),
    fullyExitable30d: tokenExits.every((t) => t.exits["30"].fullyExitable),
    validationErrorBps,
    warnings,
  };
}

/* -------------------------------- stress --------------------------------- */

export function buildStressModel(
  treasury: TreasurySnapshot,
  report: RiskReport,
): StressModel {
  const stableUsd = sum(
    treasury.holdings.filter((h) => h.token.category === "stable").map((h) => h.valueUsd),
  );
  const riskyUsd = sum(
    treasury.holdings.filter((h) => h.token.category !== "stable").map((h) => h.valueUsd),
  );
  return {
    burnUsd: treasury.burnUsd,
    stableUsd,
    riskyUsd,
    assumptions: report.assumptions,
    tokens: treasury.holdings.map((h) => ({
      mint: h.mint,
      symbol: h.symbol,
      category: h.token.category,
      valueUsd: h.valueUsd,
      priceUsd: h.priceUsd,
      amount: h.amount,
      pools: h.token.pools.map((p) => ({
        id: p.id,
        name: p.name,
        dex: p.dex,
        depthUsd: p.depthUsd,
        feeBps: p.feeBps,
        medianHourlyVolumeUsd: p.medianHourlyVolumeUsd,
        reserveUsd: p.reserveUsd,
      })),
    })),
    baseRunwayMonths: report.runway.monthsP50,
    baseFan: report.runway.fan,
    baseDeterministicMonths: report.runway.monthsDeterministic,
    baseRealizable1d: report.realizable["1"].realizableUsd,
    baseRealizable7d: report.realizable["7"].realizableUsd,
    baseRealizable30d: report.realizable["30"].realizableUsd,
  };
}

function shockedValue(token: StressModel["tokens"][number], shocks: StressShocks): number {
  if (token.category === "stable") {
    return token.valueUsd * (1 - shocks.stableDepegPct / 100);
  }
  if (token.category === "sol" || token.category === "major") {
    return token.valueUsd * (1 + shocks.solPct / 100);
  }
  return token.valueUsd * (1 + shocks.longtailPct / 100);
}

function compactExit(
  token: StressModel["tokens"][number],
  valueUsd: number,
  horizonDays: number,
  participationPct: number,
  priorityBps: number,
  factor = 1,
): { capacity: number; realizable: number; impact: number; fee: number; priority: number } {
  if (token.category === "stable") {
    const fee = valueUsd * 0.0002;
    return { capacity: valueUsd, realizable: valueUsd - fee, impact: 0, fee, priority: 0 };
  }
  const pools: AllocationPool[] = token.pools
    .filter((p) => p.depthUsd > 0 && p.medianHourlyVolumeUsd > 0)
    .map((p) => ({
      id: p.id,
      depthUsd: p.depthUsd * factor,
      feeBps: p.feeBps + priorityBps,
      capUsd: (participationPct / 100) * p.medianHourlyVolumeUsd * factor * 24 * horizonDays,
    }));
  const capacity = sum(pools.map((p) => p.capUsd));
  const target = Math.min(valueUsd, capacity);
  const alloc = allocateAcrossPools(pools, target);
  const out = sum(alloc.allocations.map((a) => a.outUsd));
  const fee = sum(
    alloc.allocations.map((a) => {
      const pool = token.pools.find((p) => p.id === a.poolId);
      return a.notionalUsd * ((pool?.feeBps ?? 0) / 10_000);
    }),
  );
  const priority = sum(alloc.allocations.map((a) => a.notionalUsd * (priorityBps / 10_000)));
  const impact = Math.max(0, target - out - fee - priority);
  return { capacity, realizable: out, impact, fee, priority };
}

export function computeStress(model: StressModel, shocks: StressShocks) {
  const participation = clamp(shocks.participationPct, 0.1, 100);
  let marked = 0;
  let cap1 = 0;
  let cap7 = 0;
  let cap30 = 0;
  let real1 = 0;
  let real7 = 0;
  let real30 = 0;
  let stable = 0;
  let risky = 0;
  const scenarioPools: AllocationPool[] = [];

  for (const token of model.tokens) {
    const value = shockedValue(token, shocks);
    const factor =
      token.category === "stable"
        ? 1
        : token.category === "sol" || token.category === "major"
          ? 1 + shocks.solPct / 100
          : 1 + (shocks.longtailPct + 0.6 * shocks.solPct) / 100;
    marked += value;
    if (token.category === "stable") {
      stable += value;
      cap1 += value;
      cap7 += value;
      cap30 += value;
      real1 += value * 0.9998;
      real7 += value * 0.9998;
      real30 += value * 0.9998;
      continue;
    }
    risky += value;
    const e1 = compactExit(token, value, 1, participation, model.assumptions.priorityBps, factor);
    const e7 = compactExit(token, value, 7, participation, model.assumptions.priorityBps, factor);
    const e30 = compactExit(token, value, 30, participation, model.assumptions.priorityBps, factor);
    cap1 += e1.capacity;
    cap7 += e7.capacity;
    cap30 += e30.capacity;
    real1 += e1.realizable;
    real7 += e7.realizable;
    real30 += e30.realizable;

    // Build the same 30-day flow curve the base runway uses, with depth and
    // volume marked to the scenario price.
    const tokenCapacity = e30.capacity;
    const scale = tokenCapacity > 0 ? Math.min(1, value / tokenCapacity) : 0;
    for (const p of token.pools) {
      if (!(p.depthUsd > 0) || !(p.medianHourlyVolumeUsd > 0)) continue;
      scenarioPools.push({
        id: `${token.mint}:${p.id}`,
        depthUsd: p.depthUsd * factor,
        feeBps: p.feeBps + model.assumptions.priorityBps,
        capUsd:
          (participation / 100) * p.medianHourlyVolumeUsd * factor * 24 * 30 * scale,
      });
    }
  }

  const curve: LiquidationPoint[] = [{ notionalUsd: 0, netUsd: 0 }];
  const curveMax = Math.min(
    sum(scenarioPools.map((p) => p.capUsd)),
    Math.max(0, risky),
  );
  for (let i = 1; i <= 60; i++) {
    const target = (curveMax * i) / 60;
    const alloc = allocateAcrossPools(scenarioPools, target);
    curve.push({
      notionalUsd: sum(alloc.allocations.map((a) => a.notionalUsd)),
      netUsd: sum(alloc.allocations.map((a) => a.outUsd)),
    });
  }

  const burn = model.burnUsd * Math.max(0, shocks.burnMultiplier);
  let cash = stable;
  let riskyBook = risky;
  let scenarioMonths = 0;
  if (burn > 0) {
    for (let m = 0; m < 36; m++) {
      if (cash >= burn) {
        cash -= burn;
        scenarioMonths = m + 1;
        continue;
      }
      const need = burn - cash;
      const sale = saleForNeed(curve, need, riskyBook);
      if (sale.netUsd + 1e-6 < need) {
        scenarioMonths = m + Math.min(1, cash / burn);
        break;
      }
      cash = 0;
      riskyBook = Math.max(0, riskyBook - sale.notionalUsd);
      scenarioMonths = m + 1;
    }
  } else {
    scenarioMonths = 36;
  }
  const baseRatio =
    model.baseDeterministicMonths > 0 && Number.isFinite(model.baseDeterministicMonths)
      ? Math.min(3, Math.max(0.05, scenarioMonths / model.baseDeterministicMonths))
      : 1;
  const fan = model.baseFan.map((p) => ({
    month: p.month,
    p10: p.p10 * baseRatio,
    p50: p.p50 * baseRatio,
    p90: p.p90 * baseRatio,
  }));

  return {
    markedUsd: marked,
    capacity1d: cap1,
    capacity7d: cap7,
    capacity30d: cap30,
    realizable1d: real1,
    realizable7d: real7,
    realizable30d: real30,
    stableUsd: stable,
    riskyUsd: risky,
    burnUsd: burn,
    scenarioMonths,
    fan,
    haircut1d: cap1 > 0 ? 1 - real1 / cap1 : 0,
    notExitable1d: Math.max(0, marked - cap1),
    solFactor: 1 + shocks.solPct / 100,
    longtailFactor: 1 + shocks.longtailPct / 100,
  };
}

export function stressDefaults(model: StressModel): StressShocks {
  return {
    solPct: 0,
    longtailPct: 0,
    stableDepegPct: 0,
    burnMultiplier: 1,
    participationPct: model.assumptions.participationPct,
  };
}

/* -------------------------------- helpers -------------------------------- */

export function exitUtilisation(exit: HorizonExit): number {
  return exit.requestedUsd > 0 ? exit.capacityUsd / exit.requestedUsd : 0;
}

export function poolCapacityAtHaircut(pool: PoolSnapshot, haircut: number): number {
  if (!(pool.depthUsd > 0)) return 0;
  const f = pool.feeBps / 10_000;
  if (haircut <= f) return 0;
  if (haircut >= 1) return Infinity;
  return pool.depthUsd * ((1 - f) / (1 - haircut) - 1);
}

export function singlePoolCurve(pool: PoolSnapshot, points = 40): { notional: number; haircut: number }[] {
  const max = Math.max(pool.depthUsd * 0.8, 1);
  return Array.from({ length: points }, (_, i) => {
    const x = (max * (i + 1)) / points;
    return {
      notional: x,
      haircut: 1 - netOut(x, pool.depthUsd, pool.feeBps) / x,
    };
  });
}

export { netOut, priceImpact };
