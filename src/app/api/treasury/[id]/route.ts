import { NextResponse } from "next/server";
import { riskFor } from "@/lib/risk";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const url = new URL(req.url);
  const q = queryToParams({
    participation: url.searchParams.get("participation") ?? undefined,
    burn: url.searchParams.get("burn") ?? undefined,
    paths: url.searchParams.get("paths") ?? undefined,
  });
  try {
    const treasury = await loadTreasury(decodeURIComponent(id), q.participation, q.burn, q.paths);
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
      return NextResponse.json({ error: err.message, code: err.code }, { status: 404 });
    }
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load treasury." },
      { status: 500 },
    );
  }
}
