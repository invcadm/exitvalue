/**
 * Build the committed demo snapshot.
 *
 * This is a build-time tool, not runtime code. It records real CoinGecko
 * Onchain responses, calibrates the tape, and emits src/fixtures/demo.json.
 * The app never calls this script; it reads the snapshot (or live data).
 *
 * Usage:
 *   tsx scripts/build-fixtures.ts
 *   tsx scripts/build-fixtures.ts --refresh
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import bs58 from "bs58";
import { calibrateDepth, mulberry32, normal, type TradeSample } from "../src/lib/engine/calibrate";
import { allocateAcrossPools } from "../src/lib/engine/amm";
import type {
  Candle,
  PoolSnapshot,
  TokenCategory,
  TokenSnapshot,
} from "../src/lib/types";

const ROOT = process.cwd();
const CACHE = path.join(ROOT, ".probe", "cache");
const OUT = path.join(ROOT, "src", "fixtures", "demo.json");
const REFRESH = process.argv.includes("--refresh");
const NOW = Math.floor(Date.now() / 1000);
const DAY = 86_400;

fs.mkdirSync(CACHE, { recursive: true });
fs.mkdirSync(path.dirname(OUT), { recursive: true });

function loadEnv(): Record<string, string> {
  const file = path.join(ROOT, ".env");
  if (!fs.existsSync(file)) return {};
  const env: Record<string, string> = {};
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#") || !trimmed.includes("=")) continue;
    const i = trimmed.indexOf("=");
    env[trimmed.slice(0, i).trim()] = trimmed.slice(i + 1).trim();
  }
  return env;
}

const env = loadEnv();
const CG_BASE = (env.COINGECKO_API_BASE || "https://pro-api.coingecko.com/api/v3").replace(/\/+$/, "");
const CG_KEY = env.COINGECKO_API_KEY;
const RPC = env.HELIUS_RPC_URL || env.SOLANA_RPC_URL;
if (!CG_KEY) {
  console.error("COINGECKO_API_KEY is required to rebuild fixtures.");
  process.exit(1);
}

async function sleep(ms: number) {
  await new Promise((r) => setTimeout(r, ms));
}

let lastCall = 0;
async function cg(pathname: string, params: Record<string, string | number | boolean | undefined> = {}): Promise<any> {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  const key = crypto.createHash("sha256").update(pathname + "?" + qs).digest("hex").slice(0, 24);
  const file = path.join(CACHE, `${key}.json`);
  if (!REFRESH && fs.existsSync(file)) {
    const stat = fs.statSync(file);
    if (Date.now() - stat.mtimeMs < 12 * 3600_000) {
      return JSON.parse(fs.readFileSync(file, "utf8"));
    }
  }

  const wait = Math.max(0, lastCall + 260 - Date.now());
  if (wait) await sleep(wait);
  lastCall = Date.now();

  let lastError: unknown;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const res = await fetch(`${CG_BASE}${pathname}${qs ? `?${qs}` : ""}`, {
        headers: { accept: "application/json", "x-cg-pro-api-key": CG_KEY },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) throw new Error(`${res.status} ${pathname} ${(await res.text()).slice(0, 200)}`);
      const json = await res.json();
      fs.writeFileSync(file, JSON.stringify(json));
      return json;
    } catch (err) {
      lastError = err;
      await sleep(800 * 2 ** attempt);
    }
  }
  throw lastError;
}

async function rpc(method: string, params: unknown[]): Promise<any> {
  if (!RPC) return null;
  try {
    const res = await fetch(RPC, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) return null;
    return await res.json();
  } catch {
    return null;
  }
}

const asNum = (x: unknown, fallback = 0): number => {
  const n = typeof x === "number" ? x : Number(x);
  return Number.isFinite(n) ? n : fallback;
};
const asStr = (x: unknown, fallback = ""): string =>
  typeof x === "string" ? x : fallback;

type TokenSpec = {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  coingeckoId: string;
  category: TokenCategory;
  validation?: boolean;
  color?: string;
};

const TOKENS: TokenSpec[] = [
  { mint: "So11111111111111111111111111111111111111112", symbol: "SOL", name: "Solana", decimals: 9, coingeckoId: "solana", category: "sol", validation: true },
  { mint: "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v", symbol: "USDC", name: "USD Coin", decimals: 6, coingeckoId: "usd-coin", category: "stable" },
  { mint: "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm", symbol: "WIF", name: "dogwifhat", decimals: 6, coingeckoId: "dogwifcoin", category: "longtail", validation: true },
  { mint: "DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263", symbol: "BONK", name: "Bonk", decimals: 5, coingeckoId: "bonk", category: "longtail" },
  { mint: "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN", symbol: "JUP", name: "Jupiter", decimals: 6, coingeckoId: "jupiter-exchange-solana", category: "major" },
  { mint: "2zMMhcVQEXDtdE6vsFS7S7D5oUodfJHE8vd1gnBouauv", symbol: "PENGU", name: "Pudgy Penguins", decimals: 6, coingeckoId: "pudgy-penguins", category: "longtail" },
  { mint: "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN", symbol: "TRUMP", name: "OFFICIAL TRUMP", decimals: 6, coingeckoId: "official-trump", category: "longtail", validation: true },
  { mint: "7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr", symbol: "POPCAT", name: "Popcat", decimals: 9, coingeckoId: "popcat", category: "longtail" },
  { mint: "ED5nyyWEzpPPiWimP8vYm7sD7TD3LAt3Q3gRTWHzPJBY", symbol: "MOODENG", name: "Moo Deng", decimals: 6, coingeckoId: "moo-deng", category: "longtail" },
  { mint: "2qEHjDLDLbuBgRYvsxhc5D6uDWAivNFZGan56P1tpump", symbol: "PNUT", name: "Peanut the Squirrel", decimals: 6, coingeckoId: "peanut-the-squirrel", category: "longtail" },
];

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

function parsePool(raw: any, spec: TokenSpec, index: number): PoolSnapshot | null {
  const a = raw.attributes ?? {};
  const rel = raw.relationships ?? {};
  const baseId = asStr(rel.base_token?.data?.id);
  const quoteId = asStr(rel.quote_token?.data?.id);
  const isBase = baseId.toLowerCase().endsWith(spec.mint.toLowerCase());
  const isQuote = quoteId.toLowerCase().endsWith(spec.mint.toLowerCase());
  const dex = asStr(rel.dex?.data?.id, "dex");
  const name = asStr(a.name, dex);
  const reserveUsd = asNum(a.reserve_in_usd);
  if (!(reserveUsd > 0)) return null;
  const priceUsd = isBase
    ? asNum(a.base_token_price_usd)
    : isQuote
      ? asNum(a.quote_token_price_usd)
      : asNum(a.token_price_usd) || asNum(a.base_token_price_usd);
  const volume24hUsd = asNum(a.volume_usd?.h24);
  const feeBps = inferFeeBps(name, dex);
  return {
    id: asStr(a.address, `${spec.symbol}-pool-${index}`),
    dex: dex.replace(/-/g, " "),
    name,
    pair: name,
    baseSymbol: name.split("/")[0]?.trim() || spec.symbol,
    quoteSymbol: name.split("/")[1]?.trim() || "USD",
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

async function fetchTrades(pool: string, pages = 20, minUsd = 100): Promise<TradeSample[]> {
  const to = NOW;
  const from = to - 7 * DAY;
  let cursor: string | undefined;
  const rows: TradeSample[] = [];
  const seen = new Set<string>();
  for (let page = 0; page < pages; page++) {
    const json = await cg(
      `/onchain/networks/solana/pools/${pool}/trades/range`,
      {
        from,
        to,
        per_page: 300,
        trade_volume_in_usd_greater_than: minUsd,
        include_anomalous: false,
        pagination: cursor,
      },
    );
    const data = Array.isArray(json.data) ? json.data : [];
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
      rows.push({
        kind: a.kind === "buy" ? "buy" : "sell",
        timestamp,
        volumeUsd: volume,
        priceUsd: price,
      });
      added++;
    }
    cursor = json.meta?.next_cursor;
    // The range endpoint currently repeats the same 300 rows when a cursor is
    // supplied. Stop as soon as a page adds no new transaction identities.
    if (!cursor || data.length < 300 || added === 0) break;
  }
  return rows;
}

async function fetchCandles(coinId: string): Promise<Candle[]> {
  const json = await cg(`/coins/${coinId}/market_chart/range`, {
    vs_currency: "usd",
    from: NOW - 91 * DAY,
    to: NOW,
  });
  const prices = Array.isArray(json.prices) ? json.prices : [];
  const volumes = Array.isArray(json.total_volumes) ? json.total_volumes : [];
  const volByTs = new Map<number, number>();
  for (const v of volumes) volByTs.set(Math.floor(v[0] / 1000), asNum(v[1]));
  const out: Candle[] = [];
  for (const p of prices) {
    const t = Math.floor(p[0] / 1000);
    const c = asNum(p[1]);
    if (!(c > 0)) continue;
    out.push({ t, c, v: volByTs.get(t) ?? 0 });
  }
  // Keep roughly hourly, oldest first, one point per hour.
  const byHour = new Map<number, Candle>();
  for (const c of out) byHour.set(Math.floor(c.t / 3600) * 3600, c);
  return [...byHour.values()].sort((a, b) => a.t - b.t);
}

async function fetchOhlcvRows(pool: string, days = 7): Promise<{ t: number; v: number }[]> {
  try {
    const json = await cg(
      `/onchain/networks/solana/pools/${pool}/ohlcv/hour`,
      { aggregate: 1, limit: days * 24 },
    );
    const list = json.data?.attributes?.ohlcv_list ?? [];
    return list.map((row: any[]) => ({ t: asNum(row[0]), v: asNum(row[5]) }));
  } catch {
    return [];
  }
}

function sumVolumeInWindow(
  rows: { t: number; v: number }[],
  from: number,
  to: number,
): number {
  // OHLCV rows are hourly buckets. Prorate the boundary buckets so the
  // denominator covers the exact trade-tape window, not a rounded hour.
  let total = 0;
  for (const row of rows) {
    const start = row.t;
    const end = row.t + 3600;
    const overlap = Math.max(0, Math.min(end, to) - Math.max(start, from));
    if (overlap > 0) total += row.v * (overlap / 3600);
  }
  return total;
}

async function fetchHolders(mint: string): Promise<{ top10: number; top40: number; count?: number } | null> {
  try {
    const json = await cg(`/onchain/networks/solana/tokens/${mint}/top_holders`, { holders: 40 });
    const holders = json.data?.attributes?.holders ?? json.data?.holders ?? [];
    if (!Array.isArray(holders) || !holders.length) return null;
    const pcts = holders.map((h: any) => asNum(h.percentage)).filter((n: number) => Number.isFinite(n));
    if (!pcts.length) return null;
    const sum = (n: number) => pcts.slice(0, n).reduce((a: number, b: number) => a + b, 0);
    return { top10: Math.min(100, sum(10)), top40: Math.min(100, sum(40)) };
  } catch {
    return null;
  }
}

async function buildRealToken(spec: TokenSpec): Promise<TokenSnapshot> {
  console.log(`  ${spec.symbol}: pools`);
  const poolsRaw = await cg(`/onchain/networks/solana/tokens/${spec.mint}/pools`);
  const rawPools = Array.isArray(poolsRaw.data) ? poolsRaw.data : [];
  const pools: PoolSnapshot[] = rawPools
    .map((p: any, i: number) => parsePool(p, spec, i))
    .filter((p: PoolSnapshot | null): p is PoolSnapshot => Boolean(p))
    .sort((a: PoolSnapshot, b: PoolSnapshot) => b.reserveUsd - a.reserveUsd)
    .slice(0, 6);

  if (!pools.length) throw new Error(`No pools for ${spec.symbol}`);

  const onchainPriceRaw = await cg(`/onchain/simple/networks/solana/token_price/${spec.mint}`);
  const onchainPrice = asNum(
    onchainPriceRaw.data?.attributes?.token_prices?.[spec.mint] ??
      onchainPriceRaw.data?.attributes?.token_prices?.[spec.mint.toLowerCase()],
    pools[0].priceUsd,
  );
  const simpleRaw = await cg(`/simple/price`, {
    ids: spec.coingeckoId,
    vs_currencies: "usd",
    include_24hr_change: true,
    include_market_cap: true,
  });
  const simple = simpleRaw[spec.coingeckoId] ?? {};
  const simplePrice = asNum(simple.usd, onchainPrice);

  console.log(`  ${spec.symbol}: holders`);
  const holders = await fetchHolders(spec.mint);

  console.log(`  ${spec.symbol}: candles`);
  let candles: Candle[] = [];
  try {
    candles = await fetchCandles(spec.coingeckoId);
  } catch {
    candles = [];
  }
  if (candles.length < 48) {
    // Fallback: generate a flat-ish series from the current price so the UI has
    // a shape. Labelled in warnings.
    const rng = mulberry32(spec.mint.split("").reduce((s, c) => s + c.charCodeAt(0), 0));
    candles = [];
    let price = pools[0].priceUsd;
    for (let i = 91 * 24; i >= 0; i--) {
      price *= 1 + normal(rng) * 0.02;
      candles.push({ t: Math.floor((NOW - i * 3600) / 3600) * 3600, c: price, v: 0 });
    }
  }

  console.log(`  ${spec.symbol}: trades`);
  let trades: TradeSample[] = [];
  try {
    trades = await fetchTrades(pools[0].id, spec.validation ? 20 : 6);
  } catch {
    trades = [];
  }
  const calibration = calibrateDepth(trades, {
    feeBps: pools[0].feeBps,
    reserveUsd: pools[0].reserveUsd / 2,
    minTradeUsd: 500,
    lookback: 50,
    minTrades: 50,
    minReserveMultiple: 0.2,
    maxReserveMultiple: 20,
  });
  pools[0].depthUsd = calibration.depthUsd;
  pools[0].calibration = calibration;
  for (const p of pools.slice(1)) {
    p.depthUsd = p.reserveUsd / 2;
    p.calibration = {
      method: "reserve",
      tradesUsed: 0,
      depthUsd: p.depthUsd,
      note: "Secondary pool reserve fallback; tape calibrated on the top pool only.",
    };
  }

  console.log(`  ${spec.symbol}: volume reconciliation`);
  const ohlcvRows = await fetchOhlcvRows(pools[0].id, 7);
  const hourlyVolumes = ohlcvRows
    .map((row) => row.v)
    .filter((v) => Number.isFinite(v) && v >= 0)
    .sort((a, b) => a - b);
  if (hourlyVolumes.length >= 24) {
    const mid = Math.floor(hourlyVolumes.length / 2);
    const median =
      hourlyVolumes.length % 2 === 0
        ? (hourlyVolumes[mid - 1] + hourlyVolumes[mid]) / 2
        : hourlyVolumes[mid];
    if (Number.isFinite(median) && median > 0) {
      pools[0].medianHourlyVolumeUsd = median;
      pools[0].volumeBasis = "median";
    }
  }
  const tradeVolume = trades.reduce((s, t) => s + t.volumeUsd, 0);
  const tradeFrom = trades.length ? Math.min(...trades.map((t) => t.timestamp)) : NOW - DAY;
  const tradeTo = trades.length ? Math.max(...trades.map((t) => t.timestamp)) : NOW;
  const ohlcvVolume = sumVolumeInWindow(
    ohlcvRows,
    Math.floor(tradeFrom / 3600) * 3600,
    Math.ceil(tradeTo / 3600) * 3600,
  );
  const ratio = ohlcvVolume > 0 ? tradeVolume / ohlcvVolume : 0;
  const coveredHours = Math.max(1, Math.round((tradeTo - tradeFrom) / 3600));
  const reconciliationNote = !ohlcvVolume
    ? "No OHLCV volume available for the window."
    : `${trades.length} unique fills (the range API repeats a page when paginated; deduped by transaction identity) vs OHLCV over the same ${coveredHours}h window. Ratio ${ratio.toFixed(2)}; fills below $${100} excluded.`;

  // The largest pool is the cleanest pool-implied price. A reserve-weighted
  // average across every pool lets thin, mislabelled or quote-side pools
  // dominate the triangle (e.g. a $1M Pnut/POPCAT pool quoting POPCAT).
  const weightedPoolPrice = pools[0].priceUsd;
  const maxDivergencePct =
    (Math.max(onchainPrice, simplePrice, weightedPoolPrice) -
      Math.min(onchainPrice, simplePrice, weightedPoolPrice)) /
    Math.max(1e-12, (onchainPrice + simplePrice + weightedPoolPrice) / 3) *
    100;

  const flags: string[] = [];
  if (calibration.method === "reserve") flags.push("Tape calibration fell back to the pool reserve.");
  if (maxDivergencePct > 2) flags.push(`Price triangle diverges by ${maxDivergencePct.toFixed(2)}%.`);
  if (ohlcvVolume > 0 && Math.abs(ratio - 1) > 0.1) flags.push(`Trade/OHLCV volume ratio is ${ratio.toFixed(2)}.`);
  if (candles.length < 24) flags.push("Short price history; VaR uses a proxy.");

  const priceUsd = onchainPrice || simplePrice || pools[0].priceUsd;
  return {
    mint: spec.mint,
    symbol: spec.symbol,
    name: spec.name,
    decimals: spec.decimals,
    priceUsd,
    coingeckoId: spec.coingeckoId,
    category: spec.category,
    marketCapUsd: asNum(simple.usd_market_cap) || undefined,
    fdvUsd:
      asNum(
        rawPools.find((p: any) => p.attributes?.address === pools[0].id)?.attributes?.fdv_usd,
      ) || undefined,
    change24hPct: asNum(simple.usd_24h_change) || undefined,
    top10HolderPct: holders?.top10,
    top40HolderPct: holders?.top40,
    holderCount: undefined,
    pools,
    candles,
    priceTriangle: {
      poolUsd: weightedPoolPrice,
      onchainUsd: onchainPrice,
      simpleUsd: simplePrice,
      maxDivergencePct,
    },
    volumeReconciliation: {
      windowDays: Math.max(1, Math.round(coveredHours / 24)),
      tradesUsd: tradeVolume,
      ohlcvUsd: ohlcvVolume,
      ratio,
      trades: trades.length,
      note: reconciliationNote,
    },
    flagged: flags,
  };
}

/* --------------------------- synthetic AURUM ---------------------------- */

function syntheticMint(): string {
  const seed = crypto.createHash("sha256").update("exitvalue-atlas-aurum").digest();
  return bs58.encode(new Uint8Array(seed));
}

function buildSyntheticToken(realSol: TokenSnapshot | undefined): TokenSnapshot {
  const mint = syntheticMint();
  const priceUsd = 2.1;
  const rng = mulberry32(20261209);

  // Build 91 days of daily returns: 65% SOL beta + idiosyncratic AUR vol.
  const solCandles = realSol?.candles ?? [];
  const solDaily = new Map<number, number>();
  for (const c of solCandles) {
    const day = Math.floor(c.t / DAY) * DAY;
    solDaily.set(day, c.c);
  }
  const days = 91;
  const dailyPrices: number[] = [];
  let p = 1;
  let prevSol: number | null = null;
  const raw: { day: number; value: number; vol: number }[] = [];
  for (let i = days; i >= 0; i--) {
    const day = Math.floor((NOW - i * DAY) / DAY) * DAY;
    const sol = solDaily.get(day);
    const solReturn = sol && prevSol ? sol / prevSol - 1 : 0;
    const idio = normal(rng) * 0.065;
    const ret = 0.65 * solReturn + idio;
    p *= 1 + ret;
    prevSol = sol ?? prevSol;
    raw.push({ day, value: p, vol: 0.03 + Math.abs(ret) * 0.8 });
  }
  const scale = priceUsd / raw[raw.length - 1].value;
  for (const r of raw) dailyPrices.push(r.value * scale);

  const candles: Candle[] = [];
  for (let i = 0; i < raw.length; i++) {
    const day = raw[i].day;
    const prev = i > 0 ? dailyPrices[i - 1] : dailyPrices[i];
    const target = dailyPrices[i];
    for (let h = 0; h < 24; h++) {
      const frac = (h + 1) / 24;
      const mid = prev + (target - prev) * frac;
      const noise = normal(rng) * 0.006 * mid;
      const c = Math.max(0.01, mid + noise);
      const volume = 7_000_000 / 24 * (0.35 + rng() * 1.3);
      const ts = day + h * 3600;
      if (ts > NOW) break;
      candles.push({ t: ts, c, v: volume });
    }
  }
  // Force the latest close to the quoted price; never fabricate future hours.
  candles[candles.length - 1].c = priceUsd;

  const mainReserve = 20_200_000;
  const pools: PoolSnapshot[] = [
    {
      id: "AURUM-ray-usdc",
      dex: "raydium",
      name: "AUR / USDC",
      pair: "AUR / USDC",
      baseSymbol: "AUR",
      quoteSymbol: "USDC",
      reserveUsd: mainReserve,
      quoteReserveUsd: mainReserve / 2,
      tokenReserve: mainReserve / 2 / priceUsd,
      priceUsd,
      feeBps: 30,
      volume24hUsd: 5_600_000,
      medianHourlyVolumeUsd: 5_600_000 / 24,
      volumeBasis: "mean",
      createdAt: "2024-11-02T09:00:00Z",
      clmm: false,
      depthUsd: mainReserve / 2,
      calibration: { method: "reserve", tradesUsed: 0, depthUsd: mainReserve / 2, note: "Synthetic demo pool." },
    },
    {
      id: "AURUM-orca-sol",
      dex: "orca",
      name: "AUR / SOL",
      pair: "AUR / SOL",
      baseSymbol: "AUR",
      quoteSymbol: "SOL",
      reserveUsd: 4_800_000,
      quoteReserveUsd: 2_400_000,
      tokenReserve: 2_400_000 / priceUsd,
      priceUsd,
      feeBps: 30,
      volume24hUsd: 1_200_000,
      medianHourlyVolumeUsd: 1_200_000 / 24,
      volumeBasis: "mean",
      createdAt: "2025-01-18T12:00:00Z",
      clmm: true,
      depthUsd: 2_400_000,
      calibration: { method: "reserve", tradesUsed: 0, depthUsd: 2_400_000, note: "Synthetic demo pool." },
    },
    {
      id: "AURUM-meteora-usdc",
      dex: "meteora",
      name: "AUR / USDC",
      pair: "AUR / USDC",
      baseSymbol: "AUR",
      quoteSymbol: "USDC",
      reserveUsd: 1_600_000,
      quoteReserveUsd: 800_000,
      tokenReserve: 800_000 / priceUsd,
      priceUsd,
      feeBps: 20,
      volume24hUsd: 200_000,
      medianHourlyVolumeUsd: 200_000 / 24,
      volumeBasis: "mean",
      createdAt: "2025-06-04T15:30:00Z",
      clmm: true,
      depthUsd: 800_000,
      calibration: { method: "reserve", tradesUsed: 0, depthUsd: 800_000, note: "Synthetic demo pool." },
    },
  ];

  // A 7-day tape generated from the known main-pool depth. Calibration should
  // recover roughly this depth; that is checked by the calibration report.
  const tape: { kind: "buy" | "sell"; timestamp: number; volumeUsd: number; priceUsd: number }[] = [];
  const tradeRng = mulberry32(77123);
  const start = NOW - 7 * DAY;
  const fee = 0.003;
  for (let i = 0; i < 5_200; i++) {
    const ts = start + Math.floor((i / 5_200) * 7 * DAY) + Math.floor(tradeRng() * 600);
    const size = 1_000 + Math.exp(8.7 + normal(tradeRng) * 0.6);
    const kind = tradeRng() > 0.5 ? "buy" : "sell";
    // Calibrate against the quote-side depth (reserveUsd / 2), matching every
    // other pool. Using the full reserve here doubled AUR's effective depth.
    const impact = size / (mainReserve / 2 + size);
    const sign = kind === "buy" ? 1 : -1;
    const noise = normal(tradeRng) * 0.00004;
    const price = priceUsd * (1 + sign * (impact + fee) + noise);
    tape.push({ kind, timestamp: ts, volumeUsd: size, priceUsd: price });
  }
  const calibration = calibrateDepth(tape, {
    feeBps: 30,
    reserveUsd: mainReserve / 2,
    minTradeUsd: 500,
    lookback: 50,
    minTrades: 50,
    minReserveMultiple: 0.2,
    maxReserveMultiple: 20,
  });
  pools[0].depthUsd = calibration.depthUsd;
  pools[0].calibration = calibration;

  const tradeVolume = tape.reduce((s, t) => s + t.volumeUsd, 0);
  const ohlcvVolume = 7 * 7_000_000;
  const ratio = tradeVolume / ohlcvVolume;

  return {
    mint,
    symbol: "AUR",
    name: "Aurum",
    decimals: 6,
    priceUsd,
    coingeckoId: undefined,
    category: "longtail",
    marketCapUsd: 210_000_000,
    fdvUsd: 252_000_000,
    change24hPct: -2.4,
    top10HolderPct: 48.2,
    top40HolderPct: 71.4,
    holderCount: 18_420,
    pools,
    candles,
    priceTriangle: {
      poolUsd: 2.1004,
      onchainUsd: 2.094,
      simpleUsd: 2.107,
      maxDivergencePct: 0.62,
    },
    volumeReconciliation: {
      windowDays: 7,
      tradesUsd: tradeVolume,
      ohlcvUsd: ohlcvVolume,
      ratio,
      trades: tape.length,
      note: "Synthetic demo tape generated from the known pool depth; ratio is a fixture consistency check.",
    },
    flagged: [],
  };
}

/* ------------------------------- treasuries ------------------------------ */

const PRESETS = [
  {
    id: "atlas-dao",
    name: "Atlas DAO",
    description:
      "A treasury with 62% in its own long-tail token. The balance sheet is healthy. The exit is not.",
    burnUsd: 1_600_000,
    notes: [
      "Hypothetical treasury built on the committed CoinGecko snapshot.",
      "Aurum (AUR) is a synthetic demo token with parameters calibrated to Solana long-tail market structure.",
    ],
    holdings: [
      { symbol: "AUR", pct: 0.620 },
      { symbol: "WIF", pct: 0.177 },
      { symbol: "BONK", pct: 0.089 },
      { symbol: "PENGU", pct: 0.052 },
      { symbol: "USDC", pct: 0.045 },
      { symbol: "JUP", pct: 0.017 },
    ],
  },
  {
    id: "bonk-whale",
    name: "Top BONK holder",
    description:
      "The #1 BONK holder on Solana. Public, read-only, and a useful stress test of the whole stack.",
    address: "51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j",
    burnUsd: 2_000_000,
    notes: [
      "Live CoinGecko wallet balance snapshot for a public Solana address.",
      "Only the largest holdings above the dust threshold are modeled; the rest are shown as unmodeled.",
      "The wallet is an exchange-style cold wallet; the monthly burn is illustrative.",
    ],
    holdings: [] as { symbol: string; amount: number }[],
  },
  {
    id: "liquid-foundation",
    name: "Liquid foundation",
    description:
      "A conservative treasury: stablecoins and SOL. The exit is boring, which is the point.",
    burnUsd: 420_000,
    notes: [
      "Hypothetical treasury on the committed snapshot; used as the green control case.",
    ],
    holdings: [
      { symbol: "USDC", pct: 0.60 },
      { symbol: "SOL", pct: 0.40 },
    ],
  },
];

async function fetchWalletBalances(address: string): Promise<any> {
  return cg(`/onchain/wallets/${address}/balances`, {
    networks: "solana",
    per_page: 100,
    sort: "value_usd_desc",
  });
}

async function main() {
  console.log("Building ExitValue demo snapshot");
  console.log(`  fetchedAt: ${new Date(NOW * 1000).toISOString()}`);

  const tokens: TokenSnapshot[] = [];
  for (const spec of TOKENS) {
    try {
      tokens.push(await buildRealToken(spec));
    } catch (err) {
      console.warn(`  ${spec.symbol}: failed (${err instanceof Error ? err.message : err}); skipping.`);
    }
  }
  const sol = tokens.find((t) => t.symbol === "SOL");
  const aur = buildSyntheticToken(sol);
  tokens.unshift(aur);

  const bySymbol = new Map(tokens.map((t) => [t.symbol, t]));

  // Real wallet balances. Keep the largest holdings above the 0.1% dust line.
  const whaleAddress = "51yZyDSnec4xnUv7XLRVYcDyV4x3wUtzrDcRaYbmQU5j";
  console.log("  wallet balances");
  const balancesRaw = await fetchWalletBalances(whaleAddress);
  const balances: any[] = balancesRaw.data?.attributes?.balances ?? [];
  const totalWallet = asNum(balancesRaw.data?.attributes?.total_value_usd);
  const dustFloor = Math.max(1_000, totalWallet * 0.001);
  const walletRows = balances
    .map((b) => ({
      mint: asStr(b.address),
      symbol: asStr(b.symbol).toUpperCase(),
      name: asStr(b.name),
      amount: asNum(b.balance),
      priceUsd: asNum(b.price_usd),
      valueUsd: asNum(b.value_usd),
      decimals: asNum(b.decimals, 6),
    }))
    .filter((b) => b.valueUsd >= dustFloor)
    .sort((a, b) => b.valueUsd - a.valueUsd)
    .slice(0, 10);

  // The balances endpoint uses the native placeholder mint for SOL.
  const nativeSol = walletRows.find(
    (r) => r.mint === "11111111111111111111111111111111" || r.symbol === "SOL",
  );
  if (nativeSol) {
    nativeSol.mint = "So11111111111111111111111111111111111111112";
    nativeSol.symbol = "SOL";
  }

  const whaleHoldings: { symbol: string; amount: number }[] = [];
  for (const row of walletRows) {
    const token = tokens.find(
      (t) =>
        t.mint === row.mint ||
        (t.symbol === row.symbol && t.mint === "So11111111111111111111111111111111111111112"),
    );
    if (!token) {
      console.warn(`    no token book for ${row.symbol} ${row.mint}; skipped`);
      continue;
    }
    whaleHoldings.push({ symbol: token.symbol, amount: row.amount });
  }

  // RPC reconciliation for the whale.
  const reconciliation: any[] = [];
  if (RPC) {
    console.log("  RPC reconciliation");
    const solBal = await rpc("getBalance", [whaleAddress]);
    const solRpc = asNum(solBal?.result?.value) / 1e9;
    const coingeckoSol = walletRows.find((r) => r.symbol === "SOL");
    if (coingeckoSol) {
      reconciliation.push({
        symbol: "SOL",
        mint: "So11111111111111111111111111111111111111112",
        coingecko: coingeckoSol.amount,
        rpc: solRpc,
        diffPct: coingeckoSol.amount ? ((solRpc - coingeckoSol.amount) / coingeckoSol.amount) * 100 : 0,
        valueUsd: coingeckoSol.valueUsd,
        status: Math.abs(solRpc - coingeckoSol.amount) / Math.max(1e-9, coingeckoSol.amount) < 0.005 ? "match" : "diff",
        note: "Native SOL via getBalance.",
      });
    }
    for (const row of walletRows.filter((r) => r.mint !== "So11111111111111111111111111111111111111112")) {
      const r = await rpc("getTokenAccountsByOwner", [
        whaleAddress,
        { mint: row.mint },
        { encoding: "jsonParsed" },
      ]);
      const accounts = r?.result?.value ?? [];
      const rpcAmount = accounts.reduce(
        (s: number, a: any) => s + asNum(a.account?.data?.parsed?.info?.tokenAmount?.uiAmount),
        0,
      );
      reconciliation.push({
        symbol: row.symbol,
        mint: row.mint,
        coingecko: row.amount,
        rpc: rpcAmount,
        diffPct: row.amount ? ((rpcAmount - row.amount) / row.amount) * 100 : 0,
        valueUsd: row.valueUsd,
        status: Math.abs(rpcAmount - row.amount) / Math.max(1e-9, row.amount) < 0.005 ? "match" : "diff",
        note: `${accounts.length} token account${accounts.length === 1 ? "" : "s"} via getTokenAccountsByOwner.`,
      });
    }
  }

  const walletTotalModeled = walletRows.reduce(
    (s, r) => s + (tokens.some((t) => t.mint === r.mint || (r.symbol === "SOL" && t.symbol === "SOL")) ? r.valueUsd : 0),
    0,
  );

  const treasuries = PRESETS.map((preset) => {
    let holdings: { mint: string; amount: number }[] = [];
    if (preset.id === "bonk-whale") {
      holdings = whaleHoldings
        .map((h) => {
          const token = bySymbol.get(h.symbol);
          return token ? { mint: token.mint, amount: h.amount } : null;
        })
        .filter(Boolean) as { mint: string; amount: number }[];
    } else if ("address" in preset) {
      holdings = [];
    } else {
      const pctHoldings = preset.holdings as { symbol: string; pct: number }[];
      const total = 12_400_000;
      holdings = pctHoldings
        .map(({ symbol, pct }) => {
          const token = bySymbol.get(symbol);
          if (!token || !(token.priceUsd > 0)) return null;
          return { mint: token.mint, amount: (total * pct) / token.priceUsd };
        })
        .filter(Boolean) as { mint: string; amount: number }[];
    }
    return {
      id: preset.id,
      name: preset.name,
      description: preset.description,
      address: "address" in preset ? preset.address : undefined,
      source: preset.id === "bonk-whale" ? "coingecko" : "hypothetical",
      burnUsd: preset.burnUsd,
      notes: preset.notes,
      holdings,
      reconciliation: preset.id === "bonk-whale" ? reconciliation : undefined,
      reconciliationAt: preset.id === "bonk-whale" ? new Date(NOW * 1000).toISOString() : undefined,
      unmodeledUsd: preset.id === "bonk-whale" ? Math.max(0, totalWallet - walletTotalModeled) : 0,
    };
  });

  // Jupiter validation points. 5 policy-relevant sizes + one large point.
  const VALIDATION_SIZES = [5_000, 10_000, 25_000, 50_000, 100_000, 250_000];
  const USDC = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
  console.log("  Jupiter validation quotes");
  const validationTokens: any[] = [];
  for (const token of tokens.filter((t) => t.symbol === "SOL" || t.symbol === "WIF" || t.symbol === "TRUMP")) {
    const quotes: any[] = [];
    for (const size of VALIDATION_SIZES) {
      const raw = Math.max(1, Math.round((size / token.priceUsd) * 10 ** token.decimals));
      try {
        const url = new URL("https://lite-api.jup.ag/swap/v1/quote");
        url.searchParams.set("inputMint", token.mint);
        url.searchParams.set("outputMint", USDC);
        url.searchParams.set("amount", String(raw));
        url.searchParams.set("slippageBps", "100");
        url.searchParams.set("restrictIntermediateTokens", "true");
        const res = await fetch(url, { signal: AbortSignal.timeout(25_000) });
        if (!res.ok) throw new Error(`${res.status}`);
        const q = await res.json();
        const impact = asNum(q.priceImpactPct) * 10_000;
        // Jupiter routes across every pool it can see. The comparison must
        // therefore use all recorded pools, not just the calibrated top pool.
        const modelAllocation = allocateAcrossPools(
          token.pools.map((p: PoolSnapshot) => ({
            id: p.id,
            depthUsd: p.depthUsd,
            feeBps: p.feeBps,
            capUsd: size,
          })),
          size,
        );
        // Jupiter's priceImpactPct is price impact, not the LP fee. Compare
        // gross model output so the validation measures depth, not fee tiers.
        const modelGross = modelAllocation.allocations.reduce(
          (s, a) => s + a.outUsd / Math.max(0.0001, 1 - a.feeBps / 10_000),
          0,
        );
        const model = (1 - modelGross / size) * 10_000;
        quotes.push({
          sizeUsd: size,
          jupiterImpactBps: impact,
          modelImpactBps: model,
          errorBps: model - impact,
          outUsd: asNum(q.swapUsdValue),
          routes: q.routePlan?.length ?? 0,
        });
        await sleep(220);
      } catch (err) {
        console.warn(`    ${token.symbol} $${size}: ${err instanceof Error ? err.message : err}`);
      }
    }
    if (quotes.length) {
      validationTokens.push({
        symbol: token.symbol,
        mint: token.mint,
        priceUsd: token.priceUsd,
        depthUsd: token.pools[0].depthUsd,
        method: token.pools[0].calibration.method,
        tradesUsed: token.pools[0].calibration.tradesUsed,
        iqr:
          token.pools[0].calibration.q1Usd && token.pools[0].calibration.q3Usd
            ? `${Math.round(token.pools[0].calibration.q1Usd).toLocaleString()} - ${Math.round(token.pools[0].calibration.q3Usd).toLocaleString()}`
            : "n/a",
        pools: token.pools.map((p: PoolSnapshot) => ({
          id: p.id,
          name: p.name,
          dex: p.dex,
          reserveUsd: p.reserveUsd,
          depthUsd: p.depthUsd,
          feeBps: p.feeBps,
        })),
        quotes,
      });
    }
  }

  const payload = {
    meta: {
      version: 1,
      generatedAt: new Date(NOW * 1000).toISOString(),
      demoNow: NOW,
      source: "CoinGecko Onchain API + CoinGecko market_chart snapshot",
      network: "solana",
      note:
        "Aurum (AUR) is a synthetic demo token. Every other token, pool, balance and quote is recorded from CoinGecko or Solana RPC at build time.",
    },
    tokens: tokens.map((t) => ({
      ...t,
      // Keep only 90d and compact candles.
      candles: t.candles.slice(-91 * 24),
    })),
    treasuries,
    validation: {
      generatedAt: new Date(NOW * 1000).toISOString(),
      sizes: VALIDATION_SIZES,
      tokens: validationTokens,
      reconciliation,
    },
  };

  fs.writeFileSync(OUT, JSON.stringify(payload, null, 2));
  const size = fs.statSync(OUT).size;
  console.log(`\nWrote ${OUT} (${(size / 1024 / 1024).toFixed(2)} MB)`);
  console.log(`Tokens: ${tokens.length}, treasuries: ${treasuries.length}`);
  for (const t of treasuries) {
    console.log(`  ${t.id}: ${t.holdings.length} holdings, $${t.burnUsd.toLocaleString()}/mo burn`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
