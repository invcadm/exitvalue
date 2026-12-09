import { describe, expect, it } from "vitest";
import {
  buildStressModel,
  computeRisk,
  computeStress,
  DEFAULT_ASSUMPTIONS,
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
