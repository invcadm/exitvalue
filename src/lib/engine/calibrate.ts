import type { Calibration } from "@/lib/types";

export type TradeSample = {
  kind: "buy" | "sell";
  /** Unix seconds. */
  timestamp: number;
  volumeUsd: number;
  /** Executed base-token price in USD. */
  priceUsd: number;
};

export type CalibrationOptions = {
  feeBps: number;
  reserveUsd: number;
  minTradeUsd?: number;
  lookback?: number;
  minTrades?: number;
  /** Hard sanity band around the reserve, in multiples. */
  minReserveMultiple?: number;
  maxReserveMultiple?: number;
};

function median(xs: number[]): number {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

export function quantile(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const a = [...xs].sort((x, y) => x - y);
  const pos = (a.length - 1) * q;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

/**
 * Recover an effective constant-product depth from a trade tape.
 *
 * The pre-trade reference is the median of the previous `lookback` fills, which
 * is more robust than the immediately previous fill (Solana blocks often
 * contain several swaps in the same second). Impact is direction-adjusted and
 * fees are removed before solving D = x(1-i)/i. Median over the winsorised
 * 5-95% sample; fallback is the pool reserve when the tape is too thin.
 */
export function calibrateDepth(
  trades: TradeSample[],
  options: CalibrationOptions,
): Calibration {
  const {
    feeBps,
    reserveUsd,
    minTradeUsd = 500,
    lookback = 50,
    minTrades = 50,
    minReserveMultiple = 0.2,
    maxReserveMultiple = 20,
  } = options;

  const fee = Math.min(0.99, Math.max(0, feeBps / 10_000));
  const ordered = [...trades].sort((a, b) => a.timestamp - b.timestamp);
  const depths: number[] = [];

  for (let i = 0; i < ordered.length; i++) {
    const trade = ordered[i];
    const price = trade.priceUsd;
    const size = trade.volumeUsd;
    if (!(price > 0) || !(size > minTradeUsd) || !Number.isFinite(size)) continue;

    // A trade-direction-neutral reference: the midpoint of recent buy and sell
    // prices. Using the previous fill directly is biased because a run of buys
    // lifts the reference and makes the next sell look like a larger impact.
    const previous = ordered.slice(Math.max(0, i - lookback), i);
    const buyPrices = previous.filter((t) => t.kind === "buy").map((t) => t.priceUsd).filter((p) => p > 0);
    const sellPrices = previous.filter((t) => t.kind === "sell").map((t) => t.priceUsd).filter((p) => p > 0);
    if (buyPrices.length < 3 || sellPrices.length < 3) continue;
    const reference = (median(buyPrices) + median(sellPrices)) / 2;
    if (!(reference > 0)) continue;

    const raw =
      trade.kind === "buy" ? 1 - reference / price : 1 - price / reference;
    const impact = raw - fee;
    if (!(impact > 0.0005) || impact >= 0.9) continue;
    const depth = (size * (1 - impact)) / impact;
    if (Number.isFinite(depth) && depth > 0) depths.push(depth);
  }

  if (depths.length < minTrades || !(reserveUsd > 0)) {
    return {
      method: "reserve",
      tradesUsed: depths.length,
      depthUsd: reserveUsd,
      note:
        depths.length < minTrades
          ? `Only ${depths.length} usable fills; fell back to the pool reserve.`
          : "No reserve; depth unavailable.",
    };
  }

  const lo = quantile(depths, 0.05);
  const hi = quantile(depths, 0.95);
  const winsorised = depths.filter((d) => d >= lo && d <= hi);
  const centre = median(winsorised);
  const q1 = quantile(winsorised, 0.25);
  const q3 = quantile(winsorised, 0.75);
  const floor = reserveUsd * minReserveMultiple;
  const ceiling = reserveUsd * maxReserveMultiple;

  if (!Number.isFinite(centre) || centre <= 0 || centre < floor || centre > ceiling) {
    return {
      method: "reserve",
      tradesUsed: depths.length,
      depthUsd: reserveUsd,
      note: `Tape depth ${Math.round(centre || 0)} outside ${minReserveMultiple}x-${maxReserveMultiple}x reserve; fell back to reserve.`,
    };
  }

  return {
    method: "tape",
    tradesUsed: depths.length,
    depthUsd: centre,
    q1Usd: q1,
    q3Usd: q3,
    note: `Median effective depth from ${depths.length} fills, winsorised 5-95%.`,
  };
}

/** Deterministic PRNG used by fixture generation and bootstrap sampling. */
export function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/** Box-Muller normal from a uniform generator. */
export function normal(rng: () => number): number {
  const u = Math.max(1e-12, rng());
  const v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}
