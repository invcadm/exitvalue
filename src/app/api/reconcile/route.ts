import { NextResponse } from "next/server";
import { z } from "zod";
import { isValidAddress, reconcileHoldings, rpcUrl } from "@/lib/solana";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { isSameOrigin, readJsonLimited } from "@/lib/request-guard";
import { hydratePreset, presetExists } from "@/lib/fixtures";
import { getTreasurySnapshot } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  treasuryId: z.string().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const limited = rateLimit(req, "reconcile", 10);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("reconcile", 30);
  if (!global.allowed) return tooManyRequests(global.retryAfter);

  if (!rpcUrl()) {
    return NextResponse.json(
      { error: "No Solana RPC configured. Set HELIUS_RPC_URL or SOLANA_RPC_URL.", rows: [] },
      { status: 503 },
    );
  }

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
    return NextResponse.json({ error: "Invalid reconciliation request." }, { status: 400 });
  }

  // Bind the RPC calls to a treasury the app already loaded. The caller cannot
  // use this endpoint as a generic Solana RPC proxy for arbitrary holdings.
  const treasury = presetExists(body.treasuryId)
    ? hydratePreset(body.treasuryId)
    : getTreasurySnapshot(body.treasuryId);
  if (!treasury) {
    return NextResponse.json({ error: "Treasury snapshot not found." }, { status: 404 });
  }
  if (!treasury.address || !isValidAddress(treasury.address)) {
    return NextResponse.json(
      { error: "This treasury has no on-chain address to reconcile." },
      { status: 400 },
    );
  }

  const rows = await reconcileHoldings(
    treasury.address,
    treasury.holdings.map((h) => ({
      mint: h.mint,
      symbol: h.symbol,
      amount: h.amount,
      valueUsd: h.valueUsd,
    })),
  );
  if (!rows) {
    return NextResponse.json({ error: "RPC read failed." }, { status: 502 });
  }
  return NextResponse.json({
    address: treasury.address,
    fetchedAt: new Date().toISOString(),
    rows,
    matches: rows.filter((r) => r.status === "match").length,
    total: rows.length,
  });
}
