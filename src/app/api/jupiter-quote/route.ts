import { NextResponse } from "next/server";
import { z } from "zod";
import { fetchJupiterQuote, USDC_MINT } from "@/lib/jupiter";
import { saveJupiterQuote } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  inputMint: z.string().min(32).max(44),
  outputMint: z.string().min(32).max(44).optional(),
  amount: z.string().regex(/^\d+$/),
  sizeUsd: z.number().positive().optional(),
  modelImpactBps: z.number().nonnegative().optional(),
  slippageBps: z.number().int().min(1).max(500).optional(),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid quote request." }, { status: 400 });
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
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Jupiter quote failed.", live: false },
      { status: 502 },
    );
  }
}
