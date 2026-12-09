import { NextResponse } from "next/server";
import { riskFor } from "@/lib/risk";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = rateLimit(req, "treasury-read", 60);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("treasury-read", 180);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  const { id } = await params;
  const url = new URL(req.url);
  const q = queryToParams({
    participation: url.searchParams.get("participation") ?? undefined,
    burn: url.searchParams.get("burn") ?? undefined,
    paths: url.searchParams.get("paths") ?? undefined,
  });
  try {
    const treasury = await loadTreasury(id, q.participation, q.burn, q.paths);
    const report = riskFor(treasury);
    return NextResponse.json(
      {
        treasury: {
          id: treasury.id,
          name: treasury.name,
          source: treasury.source,
          address: treasury.address,
          fetchedAt: treasury.fetchedAt,
          burnUsd: treasury.burnUsd,
          holdings: treasury.holdings.map((h) => ({
            mint: h.mint,
            symbol: h.symbol,
            amount: h.amount,
            priceUsd: h.priceUsd,
            valueUsd: h.valueUsd,
            category: h.token.category,
          })),
          warnings: treasury.warnings,
        },
        report,
        validationErrorBps: report.validationErrorBps,
        disclaimer: "Model estimate, not an executable quote. Read-only.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    if (err instanceof TreasuryNotFoundError) {
      const message =
        err.code === "live-disabled" || err.code === "not-found" || err.code === "invalid"
          ? err.message
          : "Treasury unavailable.";
      const status =
        err.code === "upstream" ? 502 : err.code === "live-disabled" ? 503 : 404;
      return NextResponse.json({ error: message, code: err.code }, { status });
    }
    console.error("treasury_read_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Failed to load treasury." }, { status: 500 });
  }
}
