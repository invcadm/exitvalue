import "server-only";
import { z } from "zod";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

/**
 * The public quote panel only needs the validation tokens. Restricting the
 * mint set keeps an unauthenticated route from becoming a general Jupiter
 * proxy. Operators can extend it with JUPITER_ALLOWED_MINTS.
 */
export const DEFAULT_ALLOWED_MINTS = [
  "So11111111111111111111111111111111111111112",
  "EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm",
  "6p6xgHyF7AeE6TZkSmFsko444wqoP15icUSqi2jfGiPN",
];

export function allowedJupiterMints(): Set<string> {
  const configured = process.env.JUPITER_ALLOWED_MINTS?.trim();
  const values = configured
    ? configured.split(",").map((value) => value.trim()).filter(Boolean)
    : DEFAULT_ALLOWED_MINTS;
  return new Set(values);
}

const QuoteSchema = z
  .object({
    inputMint: z.string(),
    outputMint: z.string(),
    inAmount: z.string(),
    outAmount: z.string(),
    priceImpactPct: z.string().or(z.number()),
    swapUsdValue: z.string().optional(),
    routePlan: z.array(z.unknown()).optional(),
    timeTaken: z.number().optional(),
  })
  .loose();

export type JupiterQuote = {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  priceImpactPct: number;
  swapUsdValue: number;
  routes: number;
  fetchedAt: number;
  source: "jupiter";
};

type CacheEntry = { value: JupiterQuote; at: number };
const MAX_CACHE_ENTRIES = 300;
const cache = new Map<string, CacheEntry>();
const TTL = 30_000;

function cacheSet(key: string, entry: CacheEntry): void {
  cache.delete(key);
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, entry);
}

export async function fetchJupiterQuote(input: {
  inputMint: string;
  outputMint: string;
  amount: string;
  slippageBps?: number;
}): Promise<JupiterQuote> {
  const base = (process.env.JUPITER_API_URL ?? "https://lite-api.jup.ag/swap/v1").replace(/\/+$/, "");
  const qs = new URLSearchParams({
    inputMint: input.inputMint,
    outputMint: input.outputMint,
    amount: input.amount,
    slippageBps: String(input.slippageBps ?? 100),
    restrictIntermediateTokens: "true",
  });
  const key = qs.toString();
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.value;

  const res = await fetch(`${base}/quote?${key}`, {
    headers: {
      accept: "application/json",
      ...(process.env.JUPITER_API_KEY ? { "x-api-key": process.env.JUPITER_API_KEY } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  if (!res.ok) {
    throw new Error(`Jupiter ${res.status}: ${(await res.text()).slice(0, 200)}`);
  }
  const parsed = QuoteSchema.parse(await res.json());
  const priceImpactPct = Number(parsed.priceImpactPct);
  const swapUsdValue = Number(parsed.swapUsdValue ?? 0);
  if (!Number.isFinite(priceImpactPct) || priceImpactPct < 0) {
    throw new Error("Jupiter returned an invalid price impact.");
  }
  const quote: JupiterQuote = {
    inputMint: parsed.inputMint,
    outputMint: parsed.outputMint,
    inAmount: parsed.inAmount,
    outAmount: parsed.outAmount,
    priceImpactPct,
    swapUsdValue: Number.isFinite(swapUsdValue) && swapUsdValue >= 0 ? swapUsdValue : 0,
    routes: parsed.routePlan?.length ?? 0,
    fetchedAt: Date.now(),
    source: "jupiter",
  };
  cacheSet(key, { value: quote, at: Date.now() });
  return quote;
}

export function rawAmountForUsd(priceUsd: number, decimals: number, sizeUsd: number): string {
  if (!(priceUsd > 0) || !(sizeUsd > 0)) return "0";
  const amount = (sizeUsd / priceUsd) * 10 ** decimals;
  return Math.max(1, Math.round(amount)).toString();
}
