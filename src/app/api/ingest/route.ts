import { NextResponse } from "next/server";
import { z } from "zod";
import { ingestWallet, liveIngestEnabled } from "@/lib/live/ingest";
import { normalizeAssumptions } from "@/lib/engine/portfolio";
import { isFixtureMode } from "@/lib/coingecko";
import { isValidAddress } from "@/lib/solana";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";
import { isSameOrigin, readJsonLimited } from "@/lib/request-guard";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

const Body = z.object({
  address: z.string().min(32).max(44),
  participationPct: z.number().min(0.1).max(100).optional(),
  burnUsd: z.number().nonnegative().max(1_000_000_000_000).optional(),
});

export async function POST(req: Request) {
  if (!isSameOrigin(req)) {
    return NextResponse.json({ error: "Cross-origin request rejected." }, { status: 403 });
  }
  const limited = rateLimit(req, "ingest", 3, 60_000);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("ingest", 10, 60_000);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  if (!liveIngestEnabled()) {
    return NextResponse.json(
      { error: "Live ingest is disabled on this deployment.", live: false },
      { status: 503 },
    );
  }
  if (isFixtureMode()) {
    return NextResponse.json(
      { error: "Live mode is off. Set USE_FIXTURES=0 and COINGECKO_API_KEY.", live: false },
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
    return NextResponse.json({ error: "Invalid ingest request." }, { status: 400 });
  }
  if (!isValidAddress(body.address)) {
    return NextResponse.json({ error: "Invalid Solana address." }, { status: 400 });
  }
  try {
    const base = await ingestWallet(body.address);
    // The ingest cache shares one snapshot object across concurrent requests.
    // Apply per-request overrides to a clone rather than mutating that object.
    const treasury = {
      ...base,
      burnUsd: body.burnUsd ?? base.burnUsd,
      assumptions: normalizeAssumptions({
        ...base.assumptions,
        participationPct:
          body.participationPct ?? base.assumptions.participationPct,
      }),
    };
    return NextResponse.json({ treasury, live: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "";
    if (message.includes("budget")) {
      return NextResponse.json({ error: "Live ingest budget reached. Retry later.", live: false }, { status: 429 });
    }
    if (message.includes("disabled")) {
      return NextResponse.json({ error: "Live ingest is disabled on this deployment.", live: false }, { status: 503 });
    }
    console.error("live_ingest_failed", message);
    return NextResponse.json({ error: "Live ingest failed.", live: false }, { status: 502 });
  }
}
