import "server-only";
import { computeRisk } from "@/lib/engine/portfolio";
import { liveValidationErrorBps } from "@/lib/fixtures";
import type { RiskReport, TreasurySnapshot } from "@/lib/types";

type CacheEntry = { at: number; report: RiskReport };
const cache = new Map<string, CacheEntry>();
const MAX_CACHE = 48;
const TTL = 60_000;

function cacheKey(treasury: TreasurySnapshot, validationError: number | null): string {
  const a = treasury.assumptions;
  return [
    treasury.id,
    treasury.fetchedAt,
    treasury.burnUsd,
    treasury.totalValueUsd,
    treasury.holdings.length,
    a.participationPct,
    a.priorityBps,
    a.fixedTxCostUsd,
    a.varConfidence,
    a.bootstrapPaths,
    a.bootstrapBlockDays,
    a.runwayMonths,
    validationError ?? "n/a",
  ].join("|");
}

/**
 * Preset and repeated page renders are deterministic for a minute. Cache the
 * report so a URL farm cannot force a 3,000-path bootstrap on every request.
 * Live snapshots include fetchedAt in the key, so a refresh still recomputes.
 */
export function riskFor(treasury: TreasurySnapshot): RiskReport {
  const validationError = treasury.kind === "preset" ? liveValidationErrorBps() : null;
  const key = cacheKey(treasury, validationError);
  const now = Date.now();
  const hit = cache.get(key);
  if (hit && now - hit.at < TTL) return hit.report;

  const report = computeRisk(treasury, treasury.assumptions, validationError);
  cache.delete(key);
  if (cache.size >= MAX_CACHE) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, { at: now, report });
  return report;
}
