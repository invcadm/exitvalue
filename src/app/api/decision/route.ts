import { NextResponse } from "next/server";
import { z } from "zod";
import { hashMemo, verifyMemoSignature } from "@/lib/memo";
import { listDecisions, saveDecision } from "@/lib/db/queries";
import type { MemoPayload } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  treasuryId: z.string().min(1).max(64),
  memo: z.string().min(10).max(100_000),
  memoHash: z.string().length(64),
  signer: z.string().min(32).max(44),
  signature: z.string().min(64).max(128),
  wallet: z.string().max(40).optional(),
});

export async function POST(req: Request) {
  let body: z.infer<typeof Body>;
  try {
    body = Body.parse(await req.json());
  } catch {
    return NextResponse.json({ error: "Invalid decision payload." }, { status: 400 });
  }

  const computed = hashMemo(body.memo);
  if (computed !== body.memoHash) {
    return NextResponse.json(
      { error: "Memo hash does not match the submitted text. Sign the exact memo." },
      { status: 400 },
    );
  }
  const verified = verifyMemoSignature({
    memo: body.memo,
    signature: body.signature,
    signer: body.signer,
  });
  if (!verified) {
    return NextResponse.json(
      { error: "Signature verification failed. The memo was not signed by this wallet." },
      { status: 400 },
    );
  }

  const entry: MemoPayload = {
    treasuryId: body.treasuryId,
    memo: body.memo,
    memoHash: body.memoHash,
    signer: body.signer,
    signature: body.signature,
    wallet: body.wallet,
    createdAt: Date.now(),
    verified: true,
  };

  try {
    saveDecision(entry);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Could not persist decision log." },
      { status: 500 },
    );
  }
  return NextResponse.json({ entry, verified: true });
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const treasuryId = url.searchParams.get("treasuryId");
  if (!treasuryId) {
    return NextResponse.json({ error: "treasuryId is required." }, { status: 400 });
  }
  try {
    const entries = listDecisions(treasuryId).map((d) => ({
      ...d,
      verified:
        d.verified &&
        verifyMemoSignature({ memo: d.memo, signature: d.signature, signer: d.signer }),
    }));
    return NextResponse.json({ entries }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Decision log unavailable." },
      { status: 500 },
    );
  }
}
