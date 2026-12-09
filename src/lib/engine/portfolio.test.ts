import { describe, expect, it } from "vitest";
import {
  buildStressModel,
  computeRisk,
  computeStress,
  DEFAULT_ASSUMPTIONS,
  normalizeAssumptions,
} from "./portfolio";
import type { Candle, Holding, TokenSnapshot, TreasurySnapshot } from "@/lib/types";

function candles(days = 90, start = 1): Candle[] {
  const out: Candle[] = [];
  let price = start;
  for (let i = days; i >= 0; i--) {
    price *= i % 7 === 0 ? 0.97 : 1.004;
    out.push({ t: Date.now() / 1000 - i * 86_400, c: price, v: 0 });
  }
  return out;
}

function token(overrides: Partial<TokenSnapshot> & Pick<TokenSnapshot, "mint" | "symbol">): TokenSnapshot {
  return {
    name: overrides.symbol,
    decimals: 6,
    priceUsd: 1,
    category: "longtail",
    pools: [
      {
        id: `${overrides.symbol}-pool`,
        dex: "raydium",
        name: `${overrides.symbol} / USDC`,
        pair: `${overrides.symbol} / USDC`,
        baseSymbol: overrides.symbol,
        quoteSymbol: "USDC",
        reserveUsd: 4_000_000,
        quoteReserveUsd: 2_000_000,
        tokenReserve: 2_000_000,
        priceUsd: 1,
        feeBps: 30,
        volume24hUsd: 1_000_000,
        medianHourlyVolumeUsd: 1_000_000 / 24,
        clmm: false,
        depthUsd: 2_000_000,
        calibration: { method: "reserve", tradesUsed: 0, depthUsd: 2_000_000, note: "test" },
      },
    ],
    candles: candles(),
    priceTriangle: { poolUsd: 1, onchainUsd: 1, simpleUsd: 1, maxDivergencePct: 0 },
    volumeReconciliation: { windowDays: 7, tradesUsd: 0, ohlcvUsd: 0, ratio: 1, trades: 0, note: "test" },
    flagged: [],
    ...overrides,
  };
}

function holding(mint: string, symbol: string, amount: number, valueUsd: number, t: TokenSnapshot): Holding {
  return {
    mint,
    symbol,
    name: symbol,
    amount,
    priceUsd: valueUsd / amount,
    valueUsd,
    token: t,
  };
}

function treasury(): TreasurySnapshot {
  const risk = token({ mint: "RiskMint11111111111111111111111111111111", symbol: "RISK", priceUsd: 1, marketCapUsd: 10_000_000, top40HolderPct: 45 });
  const stable = token({
    mint: "UsdcMint11111111111111111111111111111111",
    symbol: "USDC",
    priceUsd: 1,
    category: "stable",
    pools: [],
  });
  const holdings = [
    holding(risk.mint, "RISK", 1_000_000, 1_000_000, risk),
    holding(stable.mint, "USDC", 200_000, 200_000, stable),
  ];
  return {
    id: "test",
    name: "Test treasury",
    kind: "preset",
    source: "hypothetical",
    description: "test",
    fetchedAt: new Date().toISOString(),
    totalValueUsd: 1_200_000,
    holdings,
    burnUsd: 100_000,
    assumptions: { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 },
    notes: [],
    warnings: [],
  };
}

describe("portfolio invariants", () => {
  it("keeps realizable ordered across horizons and below notional", () => {
    const report = computeRisk(treasury(), { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    const one = report.realizable["1"];
    const seven = report.realizable["7"];
    const thirty = report.realizable["30"];
    expect(one.realizableUsd).toBeLessThanOrEqual(seven.realizableUsd + 1e-6);
    expect(seven.realizableUsd).toBeLessThanOrEqual(thirty.realizableUsd + 1e-6);
    expect(thirty.realizableUsd).toBeLessThanOrEqual(report.markedUsd + 1e-6);
    expect(one.capacityUsd).toBeLessThanOrEqual(report.markedUsd + 1e-6);
  });

  it("does not count unused pool cap as exitable notional", () => {
    const t = token({ mint: "SmallMint1111111111111111111111111111111", symbol: "SMALL", priceUsd: 1 });
    const h = holding(t.mint, t.symbol, 10_000, 10_000, t);
    const small: TreasurySnapshot = {
      ...treasury(),
      holdings: [h],
      totalValueUsd: 10_000,
      burnUsd: 0,
    };
    const report = computeRisk(small, { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    const one = report.realizable["1"];
    expect(one.capacityUsd).toBeCloseTo(10_000, 4);
    expect(one.realizableUsd).toBeLessThanOrEqual(10_000);
    expect(report.waterfall.find((step) => step.key === "not-exitable")?.value).toBeCloseTo(0, 4);
  });

  it("never exceeds a pool cap in any leg", () => {
    const report = computeRisk(treasury(), { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    for (const exit of Object.values(report.realizable)) {
      for (const leg of exit.legs) {
        expect(leg.notionalUsd).toBeLessThanOrEqual(leg.capUsd + 1e-6);
        expect(leg.outUsd).toBeLessThanOrEqual(leg.notionalUsd + 1e-6);
      }
    }
  });

  it("has CVaR at least VaR and a finite HHI", () => {
    const report = computeRisk(treasury(), { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    expect(report.var.cvar95Pct).toBeGreaterThanOrEqual(report.var.var95Pct);
    expect(report.concentration.hhi).toBeGreaterThan(0);
    expect(report.concentration.effectiveN).toBeGreaterThan(0);
  });

  it("marks stables at par minus a small fee", () => {
    const report = computeRisk(treasury(), { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    const stable = report.tokens.find((t) => t.category === "stable")!;
    expect(stable.exits["1"].realizableUsd).toBeCloseTo(stable.valueUsd * 0.9998, 2);
  });

  it("clamps unsafe assumptions from URLs or storage", () => {
    const normalized = normalizeAssumptions({
      ...DEFAULT_ASSUMPTIONS,
      participationPct: Number.NaN,
      priorityBps: -100,
      fixedTxCostUsd: 1e12,
      varConfidence: 2,
      bootstrapPaths: 1e9,
      bootstrapBlockDays: 0,
      runwayMonths: 0,
    });
    expect(normalized.participationPct).toBe(5);
    expect(normalized.priorityBps).toBe(0);
    expect(normalized.fixedTxCostUsd).toBeLessThanOrEqual(1000);
    expect(normalized.varConfidence).toBeLessThanOrEqual(0.999);
    expect(normalized.bootstrapPaths).toBe(3_000);
    expect(normalized.bootstrapBlockDays).toBe(1);
    expect(normalized.runwayMonths).toBe(1);
  });

  it("does not emit non-finite values for an empty or corrupt treasury", () => {
    const t = treasury();
    t.holdings = [];
    const empty = computeRisk(t, DEFAULT_ASSUMPTIONS);
    expect(Number.isFinite(empty.daysToExitAll)).toBe(true);
    expect(Number.isFinite(empty.markedUsd)).toBe(true);
    expect(Number.isFinite(empty.realizable["1"].realizableUsd)).toBe(true);

    const corrupt = treasury();
    corrupt.holdings[0].valueUsd = Number.NaN;
    corrupt.holdings[0].amount = Number.NaN;
    const report = computeRisk(corrupt, DEFAULT_ASSUMPTIONS);
    expect(Number.isFinite(report.markedUsd)).toBe(true);
    expect(Number.isFinite(report.daysToExitAll)).toBe(true);
    expect(Number.isFinite(report.var.var95Pct)).toBe(true);
  });

  it("does not pass the VaR rule without enough history", () => {
    const t = token({
      mint: "ThinMint11111111111111111111111111111111",
      symbol: "THIN",
      priceUsd: 1,
      candles: candles(5),
    });
    const tr: TreasurySnapshot = {
      ...treasury(),
      holdings: [holding(t.mint, t.symbol, 1_000, 1_000, t)],
      totalValueUsd: 1_000,
      burnUsd: 0,
    };
    const report = computeRisk(tr, { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    expect(report.var.available).toBe(false);
    const rule = report.verdict.rules.find((r) => r.id === "var")!;
    expect(rule.available).toBe(false);
    expect(rule.pass).toBe(false);
    expect(report.verdict.level).not.toBe("green");
  });

  it("honors the runway month cap", () => {
    const tr: TreasurySnapshot = {
      ...treasury(),
      assumptions: { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500, runwayMonths: 12 },
    };
    const report = computeRisk(tr, tr.assumptions);
    expect(report.runway.monthsDeterministic).toBeLessThanOrEqual(12);
    expect(report.runway.monthsP50).toBeLessThanOrEqual(12);
    expect(report.runway.fan.at(-1)?.month).toBe(12);
  });

  it("sanitizes non-finite stress inputs", () => {
    const t = treasury();
    const report = computeRisk(t, { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    const model = buildStressModel(t, report);
    const result = computeStress(model, {
      solPct: Number.NaN,
      longtailPct: Number.NEGATIVE_INFINITY,
      stableDepegPct: 999,
      burnMultiplier: Number.NaN,
      participationPct: Number.NaN,
    });
    expect(Number.isFinite(result.markedUsd)).toBe(true);
    expect(Number.isFinite(result.realizable1d)).toBe(true);
    expect(Number.isFinite(result.scenarioMonths)).toBe(true);
  });

  it("monotone stress: a larger long-tail drawdown cannot increase realizable value", () => {
    const t = treasury();
    const report = computeRisk(t, { ...DEFAULT_ASSUMPTIONS, bootstrapPaths: 500 });
    const model = buildStressModel(t, report);
    const mild = computeStress(model, {
      solPct: 0,
      longtailPct: -20,
      stableDepegPct: 0,
      burnMultiplier: 1,
      participationPct: 5,
    });
    const severe = computeStress(model, {
      solPct: 0,
      longtailPct: -60,
      stableDepegPct: 0,
      burnMultiplier: 1,
      participationPct: 5,
    });
    expect(severe.markedUsd).toBeLessThanOrEqual(mild.markedUsd);
    expect(severe.realizable1d).toBeLessThanOrEqual(mild.realizable1d + 1e-6);
    expect(severe.scenarioMonths).toBeLessThanOrEqual(mild.scenarioMonths + 1e-6);
  });
});
