import "server-only";
import { logRawResponse } from "@/lib/db/queries";

const BASE = (process.env.COINGECKO_API_BASE ?? "https://pro-api.coingecko.com/api/v3").replace(/\/+$/, "");
const KEY = process.env.COINGECKO_API_KEY?.trim();
const PRO = BASE.includes("pro-api.coingecko.com");

export class CgError extends Error {
  constructor(
    readonly status: number,
    body: string,
  ) {
    super(`CoinGecko ${status || "network"}${body ? `: ${body.slice(0, 240)}` : ""}`);
    this.name = "CgError";
  }
  get retryable(): boolean {
    return this.status === 429 || this.status >= 500 || this.status === 0;
  }
}

export function hasApiKey(): boolean {
  return Boolean(KEY);
}

export function isFixtureMode(): boolean {
  return process.env.USE_FIXTURES === "1" || !KEY;
}

type Entry = { value: unknown; at: number; expires: number };
const MAX_CACHE_ENTRIES = 800;
const cache = new Map<string, Entry>();
const inflight = new Map<string, Promise<unknown>>();

function cacheSet(key: string, entry: Entry): void {
  cache.delete(key);
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, entry);
}

const limiter = new (class {
  private tokens = 5;
  private last = Date.now();
  async acquire() {
    for (;;) {
      const now = Date.now();
      this.tokens = Math.min(5, this.tokens + ((now - this.last) / 1000) * 5);
      this.last = now;
      if (this.tokens >= 1) {
        this.tokens -= 1;
        return;
      }
      await new Promise((r) => setTimeout(r, Math.max(25, Math.ceil(((1 - this.tokens) / 5) * 1000))));
    }
  }
})();

const breaker = { failures: 0, openUntil: 0 };

export type CgResult<T> = { value: T; ageMs: number; stale: boolean };

export async function cg<T>(
  path: string,
  params: Record<string, string | number | boolean | undefined> = {},
  ttlMs = 60_000,
  options: { log?: boolean; zigzag?: boolean } = {},
): Promise<CgResult<T>> {
  const entries = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== "")
    .sort(([a], [b]) => (a < b ? -1 : 1));
  const qs = new URLSearchParams(entries.map(([k, v]) => [k, String(v)])).toString();
  const cacheKey = `${path}?${qs}`;
  const now = Date.now();
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > now) {
    return { value: hit.value as T, ageMs: now - hit.at, stale: false };
  }
  const pending = inflight.get(cacheKey) as Promise<CgResult<T>> | undefined;
  if (pending) return pending;

  const task = (async (): Promise<CgResult<T>> => {
    if (Date.now() < breaker.openUntil) {
      if (hit) return { value: hit.value as T, ageMs: now - hit.at, stale: true };
      throw new CgError(0, "circuit breaker open after repeated upstream failures");
    }

    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      await limiter.acquire();
      try {
        const res = await fetch(`${BASE}${path}${qs ? `?${qs}` : ""}`, {
          headers: {
            accept: "application/json",
            ...(KEY ? { [PRO ? "x-cg-pro-api-key" : "x-cg-demo-api-key"]: KEY } : {}),
          },
          cache: "no-store",
          signal: AbortSignal.timeout(25_000),
        });
        if (!res.ok) throw new CgError(res.status, await res.text());
        const json = (await res.json()) as T;
        breaker.failures = 0;
        breaker.openUntil = 0;
        cacheSet(cacheKey, { value: json, at: Date.now(), expires: Date.now() + ttlMs });
        if (options.log) {
          try {
            logRawResponse(path, params, json, res.status);
          } catch {
            // Audit logging must never break a live read.
          }
        }
        return { value: json, ageMs: 0, stale: false };
      } catch (err) {
        lastError = err;
        const retryable = !(err instanceof CgError) || err.retryable;
        if (!retryable || attempt === 2) {
          if (retryable) {
            breaker.failures += 1;
            if (breaker.failures >= 3) breaker.openUntil = Date.now() + 60_000;
          }
          break;
        }
        await new Promise((r) => setTimeout(r, 500 * 2 ** attempt + Math.random() * 250));
      }
    }
    if (hit) return { value: hit.value as T, ageMs: Date.now() - hit.at, stale: true };
    throw lastError;
  })();

  inflight.set(cacheKey, task as Promise<unknown>);
  try {
    return await task;
  } finally {
    inflight.delete(cacheKey);
  }
}

const seg = encodeURIComponent;

export const endpoints = {
  walletBalances: (wallet: string) =>
    cg<unknown>(
      `/onchain/wallets/${seg(wallet)}/balances`,
      { networks: "solana", per_page: 100, sort: "value_usd_desc" },
      60_000,
      { log: true },
    ),
  walletPnl: (wallet: string) =>
    cg<unknown>(`/onchain/wallets/${seg(wallet)}/pnl`, { networks: "solana" }, 5 * 60_000),
  tokenPools: (mint: string) =>
    cg<unknown>(`/onchain/networks/solana/tokens/${seg(mint)}/pools`, {}, 60_000, { log: true }),
  topHolders: (mint: string) =>
    cg<unknown>(`/onchain/networks/solana/tokens/${seg(mint)}/top_holders`, { holders: 40 }, 60 * 60_000),
  onchainTokenPrice: (mints: string[]) =>
    cg<unknown>(`/onchain/simple/networks/solana/token_price/${mints.map(seg).join(",")}`, {}, 30_000),
  simplePrice: (ids: string[]) =>
    cg<unknown>(
      `/simple/price`,
      { ids: ids.join(","), vs_currencies: "usd", include_24hr_change: true, include_market_cap: true },
      30_000,
    ),
  marketChart: (coinId: string, from: number, to: number) =>
    cg<unknown>(
      `/coins/${seg(coinId)}/market_chart/range`,
      {
        vs_currency: "usd",
        from: Math.floor(from / 300) * 300,
        to: Math.floor(to / 300) * 300,
      },
      10 * 60_000,
    ),
  poolOhlcv: (pool: string, limit = 168) =>
    cg<unknown>(
      `/onchain/networks/solana/pools/${seg(pool)}/ohlcv/hour`,
      { aggregate: 1, limit },
      60_000,
    ),
  tradesRange: (
    pool: string,
    from: number,
    to: number,
    cursor?: string,
    minUsd = 100,
  ) =>
    cg<unknown>(
      `/onchain/networks/solana/pools/${seg(pool)}/trades/range`,
      {
        from: Math.floor(from / 300) * 300,
        to: Math.floor(to / 300) * 300,
        per_page: 300,
        trade_volume_in_usd_greater_than: minUsd,
        include_anomalous: false,
        pagination: cursor,
      },
      5 * 60_000,
    ),
};
