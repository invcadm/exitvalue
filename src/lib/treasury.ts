import "server-only";
import { cache } from "react";
import { hydratePreset, presetExists } from "@/lib/fixtures";
import { isFixtureMode } from "@/lib/coingecko";
import { ingestWallet, liveIngestEnabled } from "@/lib/live/ingest";
import { isValidAddress } from "@/lib/solana";
import { DEFAULT_ASSUMPTIONS, normalizeAssumptions } from "@/lib/engine/portfolio";
import type { TreasurySnapshot } from "@/lib/types";

export class TreasuryNotFoundError extends Error {
  constructor(
    message: string,
    readonly code: "not-found" | "live-disabled" | "invalid" | "upstream" = "not-found",
  ) {
    super(message);
    this.name = "TreasuryNotFoundError";
  }
}

export type TreasuryQuery = {
  participation?: string | string[];
  burn?: string | string[];
  paths?: string | string[];
};

function first(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

export const loadTreasury = cache(
  async (
    id: string,
    participation?: number,
    burn?: number,
    paths?: number,
  ): Promise<TreasurySnapshot> => {
    if (!id || !/^[A-Za-z0-9_-]{2,64}$/.test(id)) {
      throw new TreasuryNotFoundError("Invalid treasury id.", "invalid");
    }

    if (presetExists(id)) {
      const treasury = hydratePreset(id, {
        ...DEFAULT_ASSUMPTIONS,
        participationPct: participation ?? DEFAULT_ASSUMPTIONS.participationPct,
        bootstrapPaths: paths ?? DEFAULT_ASSUMPTIONS.bootstrapPaths,
      });
      if (!treasury) throw new TreasuryNotFoundError("Preset not found.");
      treasury.burnUsd =
        burn !== undefined && Number.isFinite(burn)
          ? Math.min(1_000_000_000_000, Math.max(0, burn))
          : treasury.burnUsd;
      return treasury;
    }

    if (!isValidAddress(id)) {
      throw new TreasuryNotFoundError("Not a preset id or a valid Solana address.");
    }
    if (!liveIngestEnabled()) {
      throw new TreasuryNotFoundError(
        "Live wallet ingest is disabled on this deployment. Use a demo treasury, or set ENABLE_LIVE_INGEST=1.",
        "live-disabled",
      );
    }
    if (isFixtureMode()) {
      throw new TreasuryNotFoundError(
        "Live wallet mode needs a CoinGecko key. Use one of the demo treasuries.",
        "live-disabled",
      );
    }
    try {
      const base = await ingestWallet(id, {
        ...DEFAULT_ASSUMPTIONS,
        participationPct: participation ?? DEFAULT_ASSUMPTIONS.participationPct,
        bootstrapPaths: paths ?? DEFAULT_ASSUMPTIONS.bootstrapPaths,
      });
      // Inflight requests share the same snapshot object. Apply request-scoped
      // overrides to a clone so two tabs cannot overwrite each other.
      const treasury: TreasurySnapshot = {
        ...base,
        assumptions: normalizeAssumptions({
          ...base.assumptions,
          participationPct: participation ?? base.assumptions.participationPct,
          bootstrapPaths: paths ?? base.assumptions.bootstrapPaths,
        }),
        burnUsd:
          burn !== undefined && Number.isFinite(burn)
            ? Math.min(1_000_000_000_000, Math.max(0, burn))
            : base.burnUsd,
      };
      return treasury;
    } catch (err) {
      throw new TreasuryNotFoundError(
        err instanceof Error ? err.message : "Live ingest failed.",
        "upstream",
      );
    }
  },
);

export function queryToParams(query: TreasuryQuery): {
  participation?: number;
  burn?: number;
  paths?: number;
} {
  const participation = Number(first(query.participation));
  const burn = Number(first(query.burn));
  const paths = Number(first(query.paths));
  return {
    participation: Number.isFinite(participation)
      ? Math.min(100, Math.max(0.1, participation))
      : undefined,
    burn: Number.isFinite(burn) ? Math.min(1_000_000_000_000, Math.max(0, burn)) : undefined,
    paths: Number.isFinite(paths) ? Math.min(3_000, Math.max(500, paths)) : undefined,
  };
}
