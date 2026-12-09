import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestWallet } from "@/lib/live/ingest";
import { isFixtureMode } from "@/lib/coingecko";
import { isValidAddress } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  address: z.string().min(32).max(44),
  participationPct: z.number().min(0.1).max(100).optional(),
  burnUsd: z.number().nonnegative().optional(),
});

export async function POST(req: Request) {
  if (isFixtureMode()) {
    return NextResponse.json(
      { error: "Live mode is off. Set USE_FIXTURES=0 and COINGECKO_API_KEY.", live: false },
      { status: 503 },
    );
  }
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid ingest request." }, { status: 400 });
  }
  if (!isValidAddress(body.address)) {
    return NextResponse.json({ error: "Invalid Solana address." }, { status: 400 });
  }
  try {
    const treasury = await ingestWallet(body.address);
    if (body.burnUsd !== undefined) treasury.burnUsd = body.burnUsd;
    if (body.participationPct !== undefined) {
      treasury.assumptions = {
        ...treasury.assumptions,
        participationPct: body.participationPct,
      };
    }
    return NextResponse.json({ treasury, live: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Live ingest failed.", live: false },
      { status: 502 },
    );
  }
}
