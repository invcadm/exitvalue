import { NextResponse } from "next/server";
import { z } from "zod";
import { hashMemo, verifyMemoSignature } from "@/lib/memo";
import { listDecisions, saveDecision } from "@/lib/db/queries";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { isSameOrigin, readJsonLimited } from "@/lib/request-guard";
import type { MemoPayload } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  treasuryId: z.string().min(2).max(64).regex(/^[A-Za-z0-9_-]+$/),
  memo: z.string().min(10).max(100_000),
  memoHash: z.string().regex(/^[a-f0-9]{64}$/),
  signer: z.string().min(32).max(44),
  signature: z.string().min(64).max(128),
  wallet: z.string().max(40).optional(),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const limited = rateLimit(req, "decision", 10);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("decision", 60);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  const read = await readJsonLimited(req, 160_000);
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
    return NextResponse.json({ error: "Invalid decision payload." }, { status: 400 });
  }

  // The treasury id is inside the signed text. A memo signed for treasury A
  // cannot be replayed under treasury B by changing the JSON field.
  const memoId = /^Treasury id:\s*(.+)$/m.exec(body.memo)?.[1]?.trim();
  if (!memoId || memoId !== body.treasuryId) {
    return NextResponse.json(
      { error: "The memo text does not belong to the submitted treasuryId." },
      { status: 400 },
    );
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
    const message = err instanceof Error ? err.message : "";
    if (message.includes("UNIQUE") || message.includes("decision_sig_uq")) {
      return NextResponse.json(
        { error: "This signature is already recorded for this treasury." },
        { status: 409 },
      );
    }
    console.error("decision_log_write_failed", message);
    return NextResponse.json({ error: "Could not persist the decision log." }, { status: 500 });
  }
  return NextResponse.json({ entry, verified: true });
}

export async function GET(req: Request) {
  const limited = rateLimit(req, "decision-read", 60);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("decision-read", 120);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  const url = new URL(req.url);
  const treasuryId = url.searchParams.get("treasuryId");
  if (!treasuryId || !/^[A-Za-z0-9_-]{2,64}$/.test(treasuryId)) {
    return NextResponse.json({ error: "A valid treasuryId is required." }, { status: 400 });
  }
  try {
    const entries = listDecisions(treasuryId).map((d) => ({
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
    return NextResponse.json({ entries }, { headers: { "cache-control": "no-store" } });
  } catch (err) {
    console.error(
      "decision_log_read_failed",
      err instanceof Error ? err.message : err,
    );
    return NextResponse.json({ error: "Decision log unavailable." }, { status: 500 });
  }
}
