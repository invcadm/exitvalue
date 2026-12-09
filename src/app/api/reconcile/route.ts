import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidAddress, reconcileHoldings, rpcUrl } from "@/lib/solana";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  address: z.string().min(32).max(44),
  holdings: z
    .array(
      z.object({
        mint: z.string().min(32).max(44),
        symbol: z.string().min(1).max(16),
        amount: z.number().nonnegative(),
        valueUsd: z.number().nonnegative(),
      }),
    )
    .max(20),
});

export async function POST(req: Request) {
  if (!rpcUrl()) {
    return NextResponse.json(
      { error: "No Solana RPC configured. Set HELIUS_RPC_URL or SOLANA_RPC_URL.", rows: [] },
      { status: 503 },
    );
  }
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid reconciliation request." }, { status: 400 });
  }
  if (!isValidAddress(body.address)) {
    return NextResponse.json({ error: "Invalid Solana address." }, { status: 400 });
  }
  const rows = await reconcileHoldings(body.address, body.holdings);
  if (!rows) {
    return NextResponse.json({ error: "RPC read failed.", rows: [] }, { status: 502 });
  }
  return NextResponse.json({
    address: body.address,
    fetchedAt: new Date().toISOString(),
    rows,
    matches: rows.filter((r) => r.status === "match").length,
    total: rows.length,
  });
}
