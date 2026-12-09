import { describe, expect, it } from "vitest";
import {
  allocateAcrossPools,
  ammInvariant,
  grossOut,
  netOut,
  notionalAtHaircut,
  notionalForNetOut,
  priceImpact,
  totalHaircut,
} from "./amm";

describe("constant product", () => {
  it("matches the hand-computed x*y=k sale", () => {
    // B=1,000,000 tokens, Q=$100,000, spot $0.10.
    // Sell 100,000 tokens: out = 100,000*100,000/(1,100,000) = $9,090.909...
    const r = ammInvariant({
      tokenReserve: 1_000_000,
      quoteReserveUsd: 100_000,
      sellTokens: 100_000,
    });
    expect(r.usdOut).toBeCloseTo(9_090.90909, 4);
    expect(r.kBefore).toBeCloseTo(1e11, 4);
    expect(r.kAfter).toBeCloseTo(1e11, 2);
    expect(1 - r.usdOut / 10_000).toBeCloseTo(r.impact, 12);
  });

  it("uses the same closed form in USD depth terms", () => {
    // The hand-computed sale is $10,000 at spot into $100,000 depth.
    expect(grossOut(10_000, 100_000)).toBeCloseTo(9_090.90909, 4);
    expect(priceImpact(10_000, 100_000)).toBeCloseTo(1 / 11, 12);
  });

  it("is monotone in size and bounded by depth", () => {
    let previous = 0;
    for (const size of [1, 10, 1_000, 100_000, 10_000_000]) {
      const out = grossOut(size, 1_000_000);
      expect(out).toBeGreaterThan(previous);
      expect(out).toBeLessThanOrEqual(1_000_000);
      previous = out;
    }
  });

  it("separates fee and impact without double counting", () => {
    const size = 50_000;
    const depth = 2_000_000;
    const feeBps = 30;
    const impact = priceImpact(size, depth);
    const net = netOut(size, depth, feeBps);
    const total = totalHaircut(size, depth, feeBps);
    expect(net).toBeCloseTo(size * (1 - impact) * (1 - feeBps / 10_000), 8);
    expect(total).toBeCloseTo(1 - (1 - impact) * (1 - feeBps / 10_000), 12);
  });

  it("inverts net output", () => {
    const depth = 3_000_000;
    const feeBps = 25;
    for (const size of [100, 25_000, 500_000, 2_000_000]) {
      const net = netOut(size, depth, feeBps);
      expect(notionalForNetOut(net, depth, feeBps)).toBeCloseTo(size, 5);
    }
  });

  it("finds capacity at a total haircut", () => {
    const depth = 20_000_000;
    const feeBps = 30;
    for (const h of [0.01, 0.02, 0.05]) {
      const x = notionalAtHaircut(depth, feeBps, h);
      expect(totalHaircut(x, depth, feeBps)).toBeCloseTo(h, 10);
    }
    expect(notionalAtHaircut(depth, 600, 0.05)).toBe(0);
  });
});

describe("water-filling allocation", () => {
  const pools = [
    { id: "deep", depthUsd: 10_000_000, feeBps: 30, capUsd: 2_000_000 },
    { id: "thin", depthUsd: 500_000, feeBps: 25, capUsd: 600_000 },
    { id: "mid", depthUsd: 2_000_000, feeBps: 20, capUsd: 1_000_000 },
  ];

  it("splits a sale and respects every cap", () => {
    const target = 1_500_000;
    const { allocations, capacityUsd, fullyAllocated } = allocateAcrossPools(pools, target);
    expect(fullyAllocated).toBe(true);
    expect(capacityUsd).toBe(3_600_000);
    expect(allocations.reduce((s, a) => s + a.notionalUsd, 0)).toBeCloseTo(target, 4);
    for (const a of allocations) expect(a.notionalUsd).toBeLessThanOrEqual(a.capUsd + 1e-6);
    // The deepest pool should take most of the order.
    const deep = allocations.find((a) => a.poolId === "deep")!;
    expect(deep.notionalUsd).toBeGreaterThan(1_000_000);
  });

  it("reports a capped allocation instead of inventing liquidity", () => {
    const target = 10_000_000;
    const { allocations, fullyAllocated } = allocateAcrossPools(pools, target);
    expect(fullyAllocated).toBe(false);
    expect(allocations.reduce((s, a) => s + a.notionalUsd, 0)).toBeCloseTo(3_600_000, 4);
    expect(allocations.every((a) => a.capped)).toBe(true);
  });

  it("gives a better blended price than putting everything in one pool", () => {
    const target = 500_000;
    const split = allocateAcrossPools(pools, target).allocations.reduce((s, a) => s + a.outUsd, 0);
    const single = netOut(target, pools[0].depthUsd, pools[0].feeBps);
    expect(split).toBeGreaterThan(single);
  });

  it("returns a zero allocation for a non-finite target", () => {
    const result = allocateAcrossPools(pools, Number.NaN);
    expect(result.allocations.every((a) => a.notionalUsd === 0)).toBe(true);
    expect(result.capacityUsd).toBe(3_600_000);
  });
});
