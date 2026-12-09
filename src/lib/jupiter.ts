import "server-only";
import { z } from "zod";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";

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
const cache = new Map<string, CacheEntry>();
const TTL = 30_000;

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
  const quote: JupiterQuote = {
    inputMint: parsed.inputMint,
    outputMint: parsed.outputMint,
    inAmount: parsed.inAmount,
    outAmount: parsed.outAmount,
    priceImpactPct: Number(parsed.priceImpactPct),
    swapUsdValue: Number(parsed.swapUsdValue ?? 0),
    routes: parsed.routePlan?.length ?? 0,
    fetchedAt: Date.now(),
    source: "jupiter",
  };
  cache.set(key, { value: quote, at: Date.now() });
  return quote;
}

export function rawAmountForUsd(priceUsd: number, decimals: number, sizeUsd: number): string {
  if (!(priceUsd > 0) || !(sizeUsd > 0)) return "0";
  const amount = (sizeUsd / priceUsd) * 10 ** decimals;
  return Math.max(1, Math.round(amount)).toString();
}
