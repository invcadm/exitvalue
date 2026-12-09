import { NextResponse } from "next/server";
import { isFixtureMode } from "@/lib/coingecko";
import { getSqlite } from "@/lib/db";
import { globalRateLimit, rateLimit, tooManyRequests } from "@/lib/rate-limit";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const limited = rateLimit(req, "health", 60);
  if (!limited.allowed) return tooManyRequests(limited.retryAfter);
  const global = globalRateLimit("health", 120);
  if (!global.allowed) return tooManyRequests(global.retryAfter);
  let db = "ok";
  try {
    getSqlite().prepare("select 1 as ok").get();
  } catch (err) {
    db = err instanceof Error ? err.message : "unavailable";
  }
  const ok = db === "ok";
  return NextResponse.json(
    {
      ok,
      mode: isFixtureMode() ? "fixture" : "live",
      db: ok ? "ok" : "error",
      time: new Date().toISOString(),
      note: "Read-only risk analytics. No custody, no transactions.",
    },
    { status: ok ? 200 : 503 },
  );
}
