import { NextResponse } from "next/server";
import { hasApiKey, isFixtureMode } from "@/lib/coingecko";
import { rpcUrl } from "@/lib/solana";
import { getSqlite } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  let db = "ok";
  try {
    getSqlite().prepare("select 1 as ok").get();
  } catch (err) {
    db = err instanceof Error ? err.message : "unavailable";
  }
  return NextResponse.json({
    ok: true,
    mode: isFixtureMode() ? "fixture" : "live",
    hasCoinGeckoKey: hasApiKey(),
    hasRpc: Boolean(rpcUrl()),
    jupiter: "keyless quote endpoint",
    db,
    time: new Date().toISOString(),
    note: "Read-only risk analytics. No custody, no transactions.",
  });
}
