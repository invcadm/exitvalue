import "server-only";
import pLimit from "p-limit";
import { calibrateDepth, mulberry32, normal, type TradeSample } from "@/lib/engine/calibrate";
import { endpoints, isFixtureMode, hasApiKey } from "@/lib/coingecko";
import {
  getTreasurySnapshot,
  saveTreasurySnapshot,
} from "@/lib/db/queries";
import { reconcileHoldings, isValidAddress } from "@/lib/solana";
import type {
  Assumptions,
  Candle,
  Holding,
  PoolSnapshot,
  TokenCategory,
  TokenSnapshot,
  TreasurySnapshot,
} from "@/lib/types";
import { DEFAULT_ASSUMPTIONS, normalizeAssumptions } from "@/lib/engine/portfolio";

const SOL_MINT = "So11111111111111111111111111111111111111112";
const NATIVE_SOL = "11111111111111111111111111111111";
const STABLES = new Set(["usd-coin", "tether", "usds", "ethena-usde", "usd1-wlfi"]);
const SOL_IDS = new Set(["solana", "wrapped-solana"]);
const MAJOR_IDS = new Set([
  "jupiter-exchange-solana",
  "jito-governance-token",
  "raydium",
  "pyth-network",
  "render-token",
]);
// Canonical Solana mints. Do not classify a token as a stablecoin from its
// symbol alone: a spoofed "USDC" must not be marked at par without liquidity.
const STABLE_MINTS = new Set([
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", // USDC
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB", // USDT
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA", // USDS
]);

type BalanceRow = {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  amount: number;
  priceUsd: number;
  valueUsd: number;
  coingeckoId?: string;
  change24hPct?: number;
};

const asNum = (x: unknown, fallback = 0): number => {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) ? n : fallback;
};
const asStr = (x: unknown, fallback = ""): string =>
  typeof x === "string" ? x : fallback;

function categoryFor(coingeckoId?: string, mint?: string): TokenCategory {
  if (mint && STABLE_MINTS.has(mint)) return "stable";
  if (coingeckoId && STABLES.has(coingeckoId)) return "stable";
  if (mint === SOL_MINT) return "sol";
  if (coingeckoId && SOL_IDS.has(coingeckoId)) return "sol";
  if (coingeckoId && MAJOR_IDS.has(coingeckoId)) return "major";
  return "longtail";
}

function inferFeeBps(name: string, dex: string): number {
  if (/(?:^|\s)0\.01%/.test(name)) return 1;
  if (/(?:^|\s)0\.05%/.test(name)) return 5;
  if (/(?:^|\s)0\.25%/.test(name)) return 25;
  if (/(?:^|\s)1%/.test(name)) return 100;
  if (/pump/i.test(dex)) return 100;
  if (/raydium/i.test(dex)) return 25;
  if (/orca/i.test(dex)) return 30;
  if (/meteora/i.test(dex)) return 20;
  return 30;
}

function isClmm(name: string, dex: string): boolean {
  return /clmm|whirlpool|concentrated|dlmm/i.test(name) || /orca|meteora/i.test(dex);
}

function parsePool(raw: unknown, mint: string, index: number): PoolSnapshot | null {
  const r = raw as Record<string, unknown>;
  const a = (r.attributes ?? {}) as Record<string, unknown>;
  const rel = (r.relationships ?? {}) as Record<string, any>;
  const baseId = asStr(rel.base_token?.data?.id);
  const quoteId = asStr(rel.quote_token?.data?.id);
  const isBase = baseId.toLowerCase().endsWith(mint.toLowerCase());
  const isQuote = quoteId.toLowerCase().endsWith(mint.toLowerCase());
  const dex = asStr(rel.dex?.data?.id, "dex");
  const name = asStr(a.name, dex);
  const reserveUsd = asNum(a.reserve_in_usd);
  if (!(reserveUsd > 0)) return null;
  const priceUsd = isBase
    ? asNum(a.base_token_price_usd)
    : isQuote
      ? asNum(a.quote_token_price_usd)
      : asNum(a.token_price_usd) || asNum(a.base_token_price_usd);
  const volume24hUsd = asNum((a.volume_usd as any)?.h24);
  const feeBps = inferFeeBps(name, dex);
  const quoteSymbol = name.split("/")[1]?.trim() || "USD";
  return {
    id: asStr(a.address, `${mint}-pool-${index}`),
    dex: dex.replace(/-/g, " "),
    name,
    pair: name,
    baseSymbol: name.split("/")[0]?.trim() || "TOKEN",
    quoteSymbol,
    reserveUsd,
    quoteReserveUsd: reserveUsd / 2,
    tokenReserve: priceUsd > 0 ? reserveUsd / 2 / priceUsd : 0,
    priceUsd,
    feeBps,
    volume24hUsd,
    medianHourlyVolumeUsd: volume24hUsd / 24,
    volumeBasis: "mean",
    createdAt: asStr(a.pool_created_at) || undefined,
    clmm: isClmm(name, dex),
    depthUsd: reserveUsd / 2,
    calibration: {
      method: "reserve",
      tradesUsed: 0,
      depthUsd: reserveUsd / 2,
      note: "Pool reserve fallback.",
    },
  };
}

async function fetchTrades(pool: string, pages = 5): Promise<TradeSample[]> {
  const to = Math.floor(Date.now() / 1000);
  const from = to - 7 * 86_400;
  let cursor: string | undefined;
  const out: TradeSample[] = [];
  const seen = new Set<string>();
  for (let page = 0; page < pages; page++) {
    const res = await endpoints.tradesRange(pool, from, to, cursor);
    const json = res.value as any;
    const data = Array.isArray(json?.data) ? json.data : [];
    let added = 0;
    for (const d of data) {
      const a = d.attributes ?? {};
      const tx = asStr(a.tx_hash);
      const price = asNum(a.kind === "buy" ? a.price_to_in_usd : a.price_from_in_usd);
      const volume = asNum(a.volume_in_usd);
      const timestamp = Math.floor(new Date(a.block_timestamp).getTime() / 1000);
      if (!Number.isFinite(timestamp) || !(price > 0) || !(volume > 0)) continue;
      const dedupeKey = `${tx || "no-tx"}:${timestamp}:${a.kind}:${volume}:${price}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);
      out.push({
        kind: a.kind === "buy" ? "buy" : "sell",
        timestamp,
        volumeUsd: volume,
        priceUsd: price,
      });
      added++;
    }
    cursor = json?.meta?.next_cursor;
    if (!cursor || data.length < 300 || added === 0) break;
  }
  return out;
}

async function fetchCandles(coinId: string | undefined, poolId: string | undefined): Promise<Candle[]> {
  const now = Math.floor(Date.now() / 1000);
  if (coinId) {
    try {
      const res = await endpoints.marketChart(coinId, now - 91 * 86_400, now);
      const json = res.value as any;
      const prices: any[] = Array.isArray(json?.prices) ? json.prices : [];
      const volumes: any[] = Array.isArray(json?.total_volumes) ? json.total_volumes : [];
      const vol = new Map<number, number>();
      for (const v of volumes) vol.set(Math.floor(v[0] / 1000), asNum(v[1]));
      const out: Candle[] = prices.map((p: any[]) => ({
        t: Math.floor(p[0] / 1000),
        c: asNum(p[1]),
        v: vol.get(Math.floor(p[0] / 1000)) ?? 0,
      }));
      return out.filter((c) => c.c > 0).sort((a, b) => a.t - b.t);
    } catch {
      // fall through to pool OHLCV
    }
  }
  if (poolId) {
    try {
      const res = await endpoints.poolOhlcv(poolId, 720);
      const list: any[] = (res.value as any)?.data?.attributes?.ohlcv_list ?? [];
      const out: Candle[] = list.map((row: any[]) => ({
        t: asNum(row[0]),
        c: asNum(row[4]),
        v: asNum(row[5]),
      }));
      return out.filter((c) => c.c > 0).sort((a, b) => a.t - b.t);
    } catch {
      // flat fallback
    }
  }
  return [];
}

async function fetchHolders(mint: string): Promise<{ top10: number; top40: number } | null> {
  try {
    const res = await endpoints.topHolders(mint);
    const json = res.value as any;
    const holders = json?.data?.attributes?.holders ?? json?.data?.holders ?? [];
    if (!Array.isArray(holders) || !holders.length) return null;
    const pcts = holders.map((h: any) => asNum(h.percentage)).filter((n: number) => n > 0);
    if (!pcts.length) return null;
    const sum = (n: number) => pcts.slice(0, n).reduce((a: number, b: number) => a + b, 0);
    return { top10: Math.min(100, sum(10)), top40: Math.min(100, sum(40)) };
  } catch {
    return null;
  }
}

function fallbackCandles(price: number): Candle[] {
  const rng = mulberry32(Math.floor(price * 1e8) || 7);
  const out: Candle[] = [];
  let p = price;
  const now = Math.floor(Date.now() / 1000);
  for (let i = 90; i >= 0; i--) {
    p *= 1 + normal(rng) * 0.015;
    out.push({ t: now - i * 86_400, c: p, v: 0 });
  }
  out[out.length - 1].c = price;
  return out;
}

async function buildToken(
  balance: BalanceRow,
  onchainPrice: number,
  simple: { usd?: number; usd_24h_change?: number; usd_market_cap?: number },
): Promise<TokenSnapshot> {
  const flags: string[] = [];
  const poolsRes = await endpoints.tokenPools(balance.mint);
  const rawPools = (poolsRes.value as any)?.data;
  const pools: PoolSnapshot[] = (Array.isArray(rawPools) ? rawPools : [])
    .map((p: any, i: number) => parsePool(p, balance.mint, i))
    .filter((p: PoolSnapshot | null): p is PoolSnapshot => Boolean(p))
    .sort((a, b) => b.reserveUsd - a.reserveUsd)
    .slice(0, 6);

  if (!pools.length) flags.push("No CoinGecko pools found; excluded from exit simulation.");

  const top = pools[0];
  let trades: TradeSample[] = [];
  if (top) {
    try {
      trades = await fetchTrades(top.id, 5);
    } catch {
      trades = [];
    }
  }
  const calibration = top
    ? calibrateDepth(trades, {
        feeBps: top.feeBps,
        reserveUsd: top.reserveUsd / 2,
        minTradeUsd: 500,
        lookback: 50,
        minTrades: 50,
        minReserveMultiple: 0.2,
        maxReserveMultiple: 20,
      })
    : {
        method: "reserve" as const,
        tradesUsed: 0,
        depthUsd: 0,
        note: "No pool.",
      };
  if (top) {
    top.depthUsd = calibration.depthUsd;
    top.calibration = calibration;
    if (calibration.method === "reserve") flags.push("Depth from reserve fallback.");
  }
  for (const p of pools.slice(1)) {
    p.depthUsd = p.reserveUsd / 2;
    p.calibration = {
      method: "reserve",
      tradesUsed: 0,
      depthUsd: p.depthUsd,
      note: "Secondary pool reserve fallback.",
    };
  }

  const candles = await fetchCandles(balance.coingeckoId, top?.id);
  if (candles.length < 24) flags.push("Short price history; VaR uses available returns.");

  let ohlcvRows: { t: number; v: number }[] = [];
  if (top) {
    try {
      const res = await endpoints.poolOhlcv(top.id, 168);
      ohlcvRows = ((res.value as any)?.data?.attributes?.ohlcv_list ?? []).map((row: any[]) => ({
        t: asNum(row[0]),
        v: asNum(row[5]),
      }));
    } catch {
      ohlcvRows = [];
    }
  }
  if (top) {
    const hourly = ohlcvRows
      .map((row) => row.v)
      .filter((v) => Number.isFinite(v) && v >= 0)
      .sort((a, b) => a - b);
    if (hourly.length >= 24) {
      const mid = Math.floor(hourly.length / 2);
      const median =
        hourly.length % 2 === 0 ? (hourly[mid - 1] + hourly[mid]) / 2 : hourly[mid];
      if (Number.isFinite(median) && median > 0) {
        top.medianHourlyVolumeUsd = median;
        top.volumeBasis = "median";
      }
    }
  }

  const tradeFrom = trades.length ? Math.min(...trades.map((t) => t.timestamp)) : 0;
  const tradeTo = trades.length ? Math.max(...trades.map((t) => t.timestamp)) : 0;
  const ohlcvVolume = tradeFrom
    ? ohlcvRows.reduce((s, r) => {
        const start = r.t;
        const end = r.t + 3600;
        const overlap = Math.max(0, Math.min(end, tradeTo) - Math.max(start, tradeFrom));
        return s + (overlap > 0 ? r.v * (overlap / 3600) : 0);
      }, 0)
    : 0;
  const tradeVolume = trades.reduce((s, t) => s + t.volumeUsd, 0);
  const ratio = ohlcvVolume > 0 ? tradeVolume / ohlcvVolume : 0;
  if (ohlcvVolume > 0 && Math.abs(ratio - 1) > 0.1) {
    flags.push(`Trade/OHLCV volume ratio ${ratio.toFixed(2)} outside ±10%.`);
  }

  const simplePrice = asNum(simple.usd, balance.priceUsd);
  const price = onchainPrice || simplePrice || balance.priceUsd;
  const weightedPoolPrice = pools.length > 0 ? pools[0].priceUsd : price;
  const maxDivergencePct =
    (Math.max(price, simplePrice, weightedPoolPrice) -
      Math.min(price, simplePrice, weightedPoolPrice)) /
    Math.max(1e-12, (price + simplePrice + weightedPoolPrice) / 3) *
    100;
  if (maxDivergencePct > 2) flags.push(`Price triangle diverges ${maxDivergencePct.toFixed(1)}%.`);

  const category = categoryFor(balance.coingeckoId, balance.mint);
  return {
    mint: balance.mint,
    symbol: balance.symbol,
    name: balance.name,
    decimals: balance.decimals,
    priceUsd: price,
    coingeckoId: balance.coingeckoId,
    category,
    marketCapUsd: asNum(simple.usd_market_cap) || undefined,
    change24hPct: asNum(simple.usd_24h_change) || balance.change24hPct,
    pools,
    candles: candles.length ? candles : fallbackCandles(price),
    priceTriangle: {
      poolUsd: weightedPoolPrice,
      onchainUsd: onchainPrice || price,
      simpleUsd: simplePrice,
      maxDivergencePct,
    },
    volumeReconciliation: {
      windowDays: tradeFrom ? Math.max(1, Math.round((tradeTo - tradeFrom) / 86_400)) : 7,
      tradesUsd: tradeVolume,
      ohlcvUsd: ohlcvVolume,
      ratio,
      trades: trades.length,
      note:
        ohlcvVolume > 0
          ? `Tape covers ${Math.round((tradeTo - tradeFrom) / 3600)}h; ratio vs OHLCV over the same window.`
          : "No OHLCV volume available.",
    },
    flagged: flags,
  };
}

const inflight = new Map<string, Promise<TreasurySnapshot>>();
const ingestBudget = { windowStart: 0, count: 0 };
const INGEST_WINDOW_MS = 10 * 60_000;
const MAX_INGESTS_PER_WINDOW = 30;

function assertIngestBudget(): void {
  const now = Date.now();
  if (now - ingestBudget.windowStart > INGEST_WINDOW_MS) {
    ingestBudget.windowStart = now;
    ingestBudget.count = 0;
  }
  if (ingestBudget.count >= MAX_INGESTS_PER_WINDOW) {
    throw new Error("Live ingest budget reached. Try again in a few minutes.");
  }
  ingestBudget.count += 1;
}

export function liveIngestEnabled(): boolean {
  return process.env.ENABLE_LIVE_INGEST === "1";
}

export async function ingestWallet(
  address: string,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
): Promise<TreasurySnapshot> {
  if (!isValidAddress(address)) throw new Error("Not a valid Solana address.");
  if (!liveIngestEnabled()) {
    throw new Error("Live ingest is disabled. Set ENABLE_LIVE_INGEST=1 on the server.");
  }
  if (isFixtureMode()) throw new Error("Live mode is off. Set USE_FIXTURES=0 and COINGECKO_API_KEY.");
  if (!hasApiKey()) throw new Error("COINGECKO_API_KEY is required for live mode.");

  const cached = getTreasurySnapshot(address);
  if (cached && Date.now() - new Date(cached.fetchedAt).getTime() < 5 * 60_000) {
    return cached;
  }
  const existing = inflight.get(address);
  if (existing) return existing;

  assertIngestBudget();
  const task = (async (): Promise<TreasurySnapshot> => {
    const balancesRes = await endpoints.walletBalances(address);
    const attrs = ((balancesRes.value as any)?.data?.attributes ?? {}) as any;
    const totalValue = asNum(attrs.total_value_usd);
    const rawBalances: any[] = Array.isArray(attrs.balances) ? attrs.balances : [];
    const floor = Math.max(1_000, totalValue * 0.001);
    const balances: BalanceRow[] = rawBalances
      .map((b) => {
        const native = asStr(b.address) === NATIVE_SOL;
        return {
          mint: native ? SOL_MINT : asStr(b.address),
          symbol: native ? "SOL" : asStr(b.symbol).toUpperCase(),
          name: native ? "Solana" : asStr(b.name),
          decimals: asNum(b.decimals, 6),
          amount: asNum(b.balance),
          priceUsd: asNum(b.price_usd),
          valueUsd: asNum(b.value_usd),
          coingeckoId: asStr(b.coingecko_coin_id) || undefined,
          change24hPct: asNum(b.h24_price_change_percentage) || undefined,
        };
      })
      .filter((b) => b.valueUsd >= floor && b.amount > 0)
      .sort((a, b) => b.valueUsd - a.valueUsd)
      .slice(0, 8);

    const mints = balances.map((b) => b.mint);
    const ids = balances.map((b) => b.coingeckoId).filter(Boolean) as string[];
    const [onchainPrices, simplePrices] = await Promise.all([
      endpoints.onchainTokenPrice(mints).catch(() => null),
      ids.length ? endpoints.simplePrice(ids).catch(() => null) : Promise.resolve(null),
    ]);
    const onchainMap = ((onchainPrices?.value as any)?.data?.attributes?.token_prices ?? {}) as Record<string, string>;
    const simpleMap = (simplePrices?.value ?? {}) as Record<string, any>;

    const limit = pLimit(3);
    const tokenResults = await Promise.allSettled(
      balances.map((b) =>
        limit(() =>
          buildToken(
            b,
            asNum(onchainMap[b.mint]),
            simpleMap[b.coingeckoId ?? ""] ?? {},
          ),
        ),
      ),
    );

    const warnings: string[] = [];
    const tokens: TokenSnapshot[] = [];
    for (let i = 0; i < tokenResults.length; i++) {
      const result = tokenResults[i];
      if (result.status === "fulfilled") {
        tokens.push(result.value);
      } else {
        const b = balances[i];
        warnings.push(`${b.symbol} could not be enriched; marked value only.`);
        tokens.push({
          mint: b.mint,
          symbol: b.symbol,
          name: b.name,
          decimals: b.decimals,
          priceUsd: b.priceUsd,
          coingeckoId: b.coingeckoId,
          category: categoryFor(b.coingeckoId, b.mint),
          change24hPct: b.change24hPct,
          pools: [],
          candles: fallbackCandles(b.priceUsd),
          priceTriangle: { poolUsd: b.priceUsd, onchainUsd: b.priceUsd, simpleUsd: b.priceUsd, maxDivergencePct: 0 },
          volumeReconciliation: { windowDays: 7, tradesUsd: 0, ohlcvUsd: 0, ratio: 0, trades: 0, note: "Enrichment failed." },
          flagged: ["Enrichment failed."],
        });
      }
    }

    // Holder concentration for the largest long-tail positions only.
    const longtails = tokens
      .filter((t) => t.category === "longtail" && t.pools.length > 0)
      .sort((a, b) => (b.marketCapUsd ?? 0) - (a.marketCapUsd ?? 0))
      .slice(0, 3);
    await Promise.all(
      longtails.map(async (t) => {
        const h = await fetchHolders(t.mint);
        if (h) {
          t.top10HolderPct = h.top10;
          t.top40HolderPct = h.top40;
        }
      }),
    );

    const holdings: Holding[] = [];
    for (let i = 0; i < balances.length; i++) {
      const token = tokens[i];
      const b = balances[i];
      if (!token || !b) continue;
      const amount = Number.isFinite(b.amount) && b.amount > 0 ? b.amount : 0;
      const price =
        Number.isFinite(token.priceUsd) && token.priceUsd > 0
          ? token.priceUsd
          : Number.isFinite(b.priceUsd) && b.priceUsd > 0
            ? b.priceUsd
            : 0;
      const valueUsd =
        amount > 0 && price > 0
          ? amount * price
          : Number.isFinite(b.valueUsd) && b.valueUsd > 0
            ? b.valueUsd
            : 0;
      holdings.push({
        mint: token.mint,
        symbol: token.symbol,
        name: token.name,
        amount,
        priceUsd: price,
        valueUsd,
        change24hPct: token.change24hPct,
        token,
      });
    }

    const reconciliation = await reconcileHoldings(address, holdings);
    const configuredBurn = Number(process.env.DEFAULT_BURN_USD ?? 250_000);
    const burnUsd =
      Number.isFinite(configuredBurn) && configuredBurn >= 0 ? configuredBurn : 250_000;
    const snapshot: TreasurySnapshot = {
      id: address,
      name: `Wallet ${address.slice(0, 4)}…${address.slice(-4)}`,
      kind: "live",
      source: "coingecko",
      address,
      description: "Live read-only treasury snapshot from CoinGecko wallet balances.",
      fetchedAt: new Date().toISOString(),
      totalValueUsd: holdings.reduce((s, h) => s + h.valueUsd, 0),
      holdings,
      burnUsd,
      assumptions: normalizeAssumptions(assumptions),
      notes: [
        "Live wallet balances from CoinGecko. Pools, tape, candles and holders are fetched on demand.",
        "Monthly burn is a default assumption; edit it in the assumptions drawer.",
      ],
      reconciliation: reconciliation ?? undefined,
      reconciliationAt: reconciliation ? new Date().toISOString() : undefined,
      other:
        totalValue > holdings.reduce((s, h) => s + h.valueUsd, 0)
          ? {
              count: Math.max(0, rawBalances.length - holdings.length),
              valueUsd: Math.max(0, totalValue - holdings.reduce((s, h) => s + h.valueUsd, 0)),
            }
          : undefined,
      warnings: [
        "Live snapshot. This is an estimate from onchain pools, not an executable quote.",
        ...warnings,
      ],
    };
    saveTreasurySnapshot(snapshot);
    return snapshot;
  })();

  inflight.set(address, task);
  try {
    return await task;
  } finally {
    inflight.delete(address);
  }
}
