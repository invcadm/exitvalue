import { NextResponse } from "next/server";
import { z } from "zod";
import { allowedJupiterMints, fetchJupiterQuote, USDC_MINT } from "@/lib/jupiter";
import { saveJupiterQuote } from "@/lib/db/queries";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { isSameOrigin, readJsonLimited } from "@/lib/request-guard";
import { isValidAddress } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  inputMint: z.string().min(32).max(44),
  outputMint: z.string().min(32).max(44).optional(),
  amount: z.string().regex(/^\d{1,30}$/),
  sizeUsd: z.number().positive().max(1_000_000_000).optional(),
  modelImpactBps: z.number().nonnegative().max(10_000).optional(),
  slippageBps: z.number().int().min(1).max(500).optional(),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const limited = rateLimit(req, "jupiter-quote", 20);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("jupiter-quote", 60);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  const read = await readJsonLimited(req, 8_000);
  if (!read.ok) {
    return NextResponse.json(
      {
        error:
          read.status === 413
            ? "Request body too large."
            : read.status === 415
              ? "Content-Type must be application/json."
              : "Invalid JSON body.",
      },
      { status: read.status },
    );
  }

  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(read.value);
  } catch {
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
  }
  if (!isValidAddress(body.inputMint)) {
    return NextResponse.json({ error: "inputMint must be a valid Solana mint address." }, { status: 400 });
  }
  if (!allowedJupiterMints().has(body.inputMint)) {
    return NextResponse.json(
      { error: "This mint is not in the quote allowlist." },
      { status: 400 },
    );
  }
  if (body.outputMint && body.outputMint !== USDC_MINT) {
    return NextResponse.json({ error: "Only USDC output is supported." }, { status: 400 });
  }
  if (BigInt(body.amount) > 18_446_744_073_709_551_615n) {
    return NextResponse.json({ error: "Quote amount exceeds u64." }, { status: 400 });
  }
  try {
    const quote = await fetchJupiterQuote({
      inputMint: body.inputMint,
      outputMint: body.outputMint ?? USDC_MINT,
      amount: body.amount,
      slippageBps: body.slippageBps,
    });
    const jupiterBps = quote.priceImpactPct * 10_000;
    const errorBps =
      body.modelImpactBps === undefined ? null : body.modelImpactBps - jupiterBps;
    try {
      saveJupiterQuote(body.inputMint, body.outputMint ?? USDC_MINT, body.amount, quote);
    } catch {
      // Quote persistence is optional; never block the panel.
    }
    return NextResponse.json(
      {
        quote,
        jupiterImpactBps: jupiterBps,
        modelImpactBps: body.modelImpactBps ?? null,
        errorBps,
        sizeUsd: body.sizeUsd ?? null,
        live: true,
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    console.error(
      "jupiter_quote_failed",
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json(
      { error: "Jupiter quote unavailable. Try again shortly.", live: false },
      { status: 502 },
    );
  }
}
