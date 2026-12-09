import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { LiquidityMap, type LiquidityToken } from "@/components/treasury/liquidity-map";
import { SectionTitle } from "@/components/ui";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";
import { riskFor } from "@/lib/risk";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Liquidity map" };

export default async function LiquidityPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const q = queryToParams(sp);
  let treasury;
  try {
    treasury = await loadTreasury(id, q.participation, q.burn, q.paths);
  } catch (err) {
    if (err instanceof TreasuryNotFoundError) {
      if (err.code === "upstream") throw err;
      notFound();
    }
    throw err;
  }
  const report = riskFor(treasury);
  const holdingByMint = new Map(treasury.holdings.map((h) => [h.mint, h]));

  const tokens: LiquidityToken[] = report.tokens.flatMap((t) => {
    const holding = holdingByMint.get(t.mint);
    if (!holding) return [];
    return [
      {
        mint: t.mint,
        symbol: t.symbol,
        name: t.name,
        category: t.category,
        valueUsd: t.valueUsd,
        priceUsd: t.priceUsd,
        amount: t.amount,
        ownPoolSharePct: t.ownPoolSharePct,
        daysToExitHalf: t.daysToExitHalf,
        top40HolderPct: t.top40HolderPct,
        marketCapUsd: t.marketCapUsd,
        sparkline: t.sparkline,
        pools: holding.token.pools.map((p) => ({
          id: p.id,
          name: p.name,
          dex: p.dex,
          reserveUsd: p.reserveUsd,
          depthUsd: p.depthUsd,
          feeBps: p.feeBps,
          volume24hUsd: p.volume24hUsd,
          medianHourlyVolumeUsd: p.medianHourlyVolumeUsd,
          volumeBasis: p.volumeBasis,
          clmm: p.clmm,
          method: p.calibration.method,
          tradesUsed: p.calibration.tradesUsed,
        })),
      } satisfies LiquidityToken,
    ];
  });

  const initialToken = typeof sp.token === "string" ? sp.token : undefined;

  return (
    <div className="space-y-4">
      <SectionTitle
        eyebrow="Liquidity map"
        title="Where the depth actually lives"
        sub="Per token, per pool. The bar is reserve; the marker is the notional that reaches a 5% all-in haircut in that pool. Route a sale to see the water-filled allocation."
      />
      <LiquidityMap
        tokens={tokens}
        assumptions={report.assumptions}
        initialToken={initialToken}
      />
    </div>
  );
}
