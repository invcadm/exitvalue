import { NextResponse } from "next/server";
import { buildValidationSummary } from "@/lib/fixtures";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { buildMemo, hashMemo, verifyMemoSignature } from "@/lib/memo";
import { riskFor } from "@/lib/risk";
import { loadTreasury, queryToParams } from "@/lib/treasury";
import { listDecisions } from "@/lib/db/queries";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const limited = rateLimit(req, "memo-read", 20);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("memo-read", 60);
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
    const validation = treasury.kind === "preset" ? buildValidationSummary() : null;
    const memo = buildMemo(treasury, report, validation);
    const memoHash = hashMemo(memo);
    let decisions: unknown[] = [];
    try {
      decisions = listDecisions(treasury.id).map((d) => ({
        treasuryId: d.treasuryId,
        memoHash: d.memoHash,
        signer: d.signer,
        signature: d.signature,
        wallet: d.wallet,
        createdAt: d.createdAt,
        verified:
          d.verified &&
          verifyMemoSignature({ memo: d.memo, signature: d.signature, signer: d.signer }),
      }));
    } catch {
      decisions = [];
    }

    if (url.searchParams.get("format") === "md") {
      return new NextResponse(memo, {
        headers: {
          "content-type": "text/markdown; charset=utf-8",
          "content-disposition": `attachment; filename="${treasury.id}-risk-memo.md"`,
          "cache-control": "no-store",
        },
      });
    }

    return NextResponse.json(
      {
        treasury: { id: treasury.id, name: treasury.name, address: treasury.address },
        memo,
        memoHash,
        verdict: report.verdict,
        markedUsd: report.markedUsd,
        realizable: report.realizable,
        decisions,
        disclaimer: "Model estimate, not an executable quote. Signature is an audit receipt.",
      },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (err) {
    console.error("memo_build_failed", err instanceof Error ? err.message : err);
    return NextResponse.json({ error: "Could not build memo." }, { status: 404 });
  }
}
