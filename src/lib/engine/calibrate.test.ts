import { describe, expect, it } from "vitest";
import { calibrateDepth, mulberry32, normal, type TradeSample } from "./calibrate";

function makeTape(
  seed: number,
  depth: number,
  feeBps: number,
  n = 600,
  sizeUsd = 5_000,
): TradeSample[] {
  const rng = mulberry32(seed);
  const base = 1;
  const tape: TradeSample[] = [];
  for (let i = 0; i < n; i++) {
    const size = sizeUsd * Math.exp(normal(rng) * 0.12);
    const kind = rng() > 0.5 ? "buy" : "sell";
    const impact = size / (depth + size);
    const noise = normal(rng) * 0.00005;
    const sign = kind === "buy" ? 1 : -1;
    const price =
      base * (1 + sign * (impact + feeBps / 10_000) + noise);
    tape.push({ kind, timestamp: 1_700_000_000 + i * 60, volumeUsd: size, priceUsd: price });
  }
  return tape;
}

describe("trade-tape calibration", () => {
  it("recovers a known depth from a noisy tape", () => {
    const cal = calibrateDepth(makeTape(7, 2_000_000, 30), {
      feeBps: 30,
      reserveUsd: 2_000_000,
    });
    expect(cal.method).toBe("tape");
    expect(cal.depthUsd).toBeGreaterThan(1_500_000);
    expect(cal.depthUsd).toBeLessThan(2_600_000);
    expect(cal.tradesUsed).toBeGreaterThan(50);
    expect(cal.q1Usd).toBeLessThan(cal.q3Usd!);
  });

  it("reports a wide IQR and still returns a depth on a lognormal tape", () => {
    const rng = mulberry32(9);
    const tape: TradeSample[] = [];
    for (let i = 0; i < 800; i++) {
      const size = Math.exp(6.5 + normal(rng) * 1.2);
      const kind = rng() > 0.5 ? "buy" : "sell";
      const impact = size / (2_000_000 + size);
      const sign = kind === "buy" ? 1 : -1;
      tape.push({
        kind,
        timestamp: 1_700_000_000 + i * 60,
        volumeUsd: size,
        priceUsd: 1 + sign * (impact + 0.003),
      });
    }
    const cal = calibrateDepth(tape, { feeBps: 30, reserveUsd: 2_000_000 });
    expect(cal.depthUsd).toBeGreaterThan(0);
    expect(cal.tradesUsed).toBeGreaterThan(50);
    expect(cal.q3Usd).toBeGreaterThan(cal.q1Usd!);
  });

  it("falls back when the tape is too thin", () => {
    const cal = calibrateDepth(makeTape(3, 2_000_000, 30, 40), {
      feeBps: 30,
      reserveUsd: 2_000_000,
    });
    expect(cal.method).toBe("reserve");
    expect(cal.depthUsd).toBe(2_000_000);
  });

  it("rejects a depth that is outside the reserve sanity band", () => {
    const cal = calibrateDepth(makeTape(11, 2_000_000, 30), {
      feeBps: 30,
      reserveUsd: 100_000,
      maxReserveMultiple: 2,
    });
    expect(cal.method).toBe("reserve");
    expect(cal.depthUsd).toBe(100_000);
  });
});
