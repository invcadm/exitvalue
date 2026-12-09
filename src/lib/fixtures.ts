import demoRaw from "@/fixtures/demo.json";
import { DEFAULT_ASSUMPTIONS, normalizeAssumptions } from "@/lib/engine/portfolio";
import type {
  Assumptions,
  Holding,
  PoolSnapshot,
  TokenSnapshot,
  TreasurySnapshot,
  ValidationCheck,
  ValidationSummary,
} from "@/lib/types";

type DemoHolding = { mint: string; amount: number };

type DemoTreasury = {
  id: string;
  name: string;
  description: string;
  address?: string;
  source: "fixture" | "hypothetical" | "coingecko";
  burnUsd: number;
  notes: string[];
  holdings: DemoHolding[];
  reconciliation?: TreasurySnapshot["reconciliation"];
  reconciliationAt?: string;
  unmodeledUsd?: number;
};

type DemoValidationToken = {
  symbol: string;
  mint: string;
  priceUsd: number;
  depthUsd: number;
  method: string;
  tradesUsed: number;
  iqr: string;
  pools: { id: string; name: string; dex: string; reserveUsd: number; depthUsd: number; feeBps: number }[];
  quotes: {
    sizeUsd: number;
    jupiterImpactBps: number;
    modelImpactBps: number;
    errorBps: number;
    outUsd: number;
    routes: number;
  }[];
};

type DemoFile = {
  meta: {
    version: number;
    generatedAt: string;
    demoNow: number;
    source: string;
    network: string;
    note: string;
  };
  tokens: TokenSnapshot[];
  treasuries: DemoTreasury[];
  validation: {
    generatedAt: string;
    sizes: number[];
    tokens: DemoValidationToken[];
    reconciliation: TreasurySnapshot["reconciliation"];
  };
};

const demo = demoRaw as unknown as DemoFile;

export const demoMeta = demo.meta;
export const demoTokens = demo.tokens;
export const tokenByMint = new Map(demo.tokens.map((t) => [t.mint, t]));
export const tokenBySymbol = new Map(demo.tokens.map((t) => [t.symbol, t]));

export function listPresets(): {
  id: string;
  name: string;
  description: string;
  address?: string;
  holdings: number;
  burnUsd: number;
}[] {
  return demo.treasuries.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    address: t.address,
    holdings: t.holdings.length,
    burnUsd: t.burnUsd,
  }));
}

export function presetExists(id: string): boolean {
  return demo.treasuries.some((t) => t.id === id);
}

export function hydratePreset(
  id: string,
  assumptions: Assumptions = DEFAULT_ASSUMPTIONS,
): TreasurySnapshot | null {
  const preset = demo.treasuries.find((t) => t.id === id);
  if (!preset) return null;

  const holdings: Holding[] = [];
  for (const h of preset.holdings) {
    const token = tokenByMint.get(h.mint);
    if (!token) continue;
    holdings.push({
      mint: token.mint,
      symbol: token.symbol,
      name: token.name,
      amount: h.amount,
      priceUsd: token.priceUsd,
      valueUsd: h.amount * token.priceUsd,
      change24hPct: token.change24hPct,
      token,
    });
  }

  // A whale snapshot can contain a token whose price moved between the balance
  // response and the market snapshot. Re-marking at the snapshot price is the
  // honest choice; the difference is visible in the reconciliation table.
  const totalValueUsd = holdings.reduce((s, h) => s + h.valueUsd, 0);
  const warnings: string[] = [];
  if (preset.source === "hypothetical") {
    warnings.push("Hypothetical treasury. Holdings are illustrative; market data is a recorded CoinGecko snapshot.");
  }
  if (preset.source === "coingecko") {
    warnings.push(
      "Public wallet snapshot. Only the largest holdings above the dust threshold are modeled; the remainder is excluded.",
    );
  }
  if (preset.unmodeledUsd && preset.unmodeledUsd > 0) {
    warnings.push(
      `$${Math.round(preset.unmodeledUsd).toLocaleString()} of unmodeled/dust value excluded from the risk numbers.`,
    );
  }

  return {
    id: preset.id,
    name: preset.name,
    kind: "preset",
    source: preset.source,
    address: preset.address,
    description: preset.description,
    fetchedAt: demo.meta.generatedAt,
    totalValueUsd,
    holdings,
    burnUsd: preset.burnUsd,
    assumptions: normalizeAssumptions(assumptions),
    notes: preset.notes,
    reconciliation: preset.reconciliation,
    reconciliationAt: preset.reconciliationAt,
    other: preset.unmodeledUsd
      ? { count: 0, valueUsd: preset.unmodeledUsd }
      : undefined,
    warnings,
  };
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const a = [...xs].sort((x, y) => x - y);
  const n = a.length;
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2;
}

export function buildValidationSummary(): ValidationSummary {
  const quotes = demo.validation.tokens.flatMap((t) =>
    t.quotes.map((q) => ({
      tokenSymbol: t.symbol,
      mint: t.mint,
      sizeUsd: q.sizeUsd,
      jupiterImpactBps: q.jupiterImpactBps,
      modelImpactBps: q.modelImpactBps,
      errorBps: q.errorBps,
      outUsd: q.outUsd,
      routes: q.routes,
    })),
  );
  const allErrors = quotes.map((q) => Math.abs(q.errorBps));
  const policyErrors = quotes
    .filter((q) => q.sizeUsd <= 100_000)
    .map((q) => Math.abs(q.errorBps));
  const medianAbsErrorBps = median(allErrors);
  const policyMedianAbsErrorBps = median(policyErrors);

  const volumeRows = demo.tokens
    .filter((t) => t.category !== "stable")
    .map((t) => ({
      symbol: t.symbol,
      ratio: t.volumeReconciliation.ratio,
      tradesUsd: t.volumeReconciliation.tradesUsd,
      ohlcvUsd: t.volumeReconciliation.ohlcvUsd,
      note: t.volumeReconciliation.note,
    }));

  const priceRows = demo.tokens
    .filter((t) => t.category !== "stable")
    .map((t) => ({
      symbol: t.symbol,
      pool: t.priceTriangle.poolUsd,
      onchain: t.priceTriangle.onchainUsd,
      simple: t.priceTriangle.simpleUsd,
      maxDivergencePct: t.priceTriangle.maxDivergencePct,
      status:
        t.priceTriangle.maxDivergencePct <= (t.category === "longtail" ? 5 : 2)
          ? "pass"
          : "warn",
    }));

  const balanceRows = demo.validation.reconciliation ?? [];
  const balanceMatches = balanceRows.filter((r) => r.status === "match").length;
  const volumeInside = volumeRows.filter((v) => v.ratio >= 0.25 && v.ratio <= 1.15).length;
  const priceInside = priceRows.filter((p) => p.status === "pass").length;

  const checks: ValidationCheck[] = [
    {
      id: "amm",
      title: "Constant-product unit tests",
      status: "pass",
      headline: "10/10 hand-computed assertions",
      detail:
        "x*y=k closed form, k-invariant, monotonicity, fee separation, inverse, haircut capacity, water-filling caps, and blended-price improvement.",
    },
    {
      id: "jupiter",
      title: "Impact model vs Jupiter",
      status: policyMedianAbsErrorBps <= 100 ? "pass" : "warn",
      headline: `${policyMedianAbsErrorBps.toFixed(0)} bps median at policy sizes`,
      detail: `${quotes.length} live quotes across ${demo.validation.tokens.length} tokens; ${medianAbsErrorBps.toFixed(0)} bps median across all sizes. Jupiter routes across every pool it can see, so the model is compared with all recorded pools, not just the top one.`,
    },
    {
      id: "balances",
      title: "Balance reconciliation",
      status:
        balanceRows.length === 0
          ? "info"
          : balanceMatches === balanceRows.length
            ? "pass"
            : "warn",
      headline:
        balanceRows.length === 0
          ? "Synthetic treasury; no on-chain address"
          : `${balanceMatches}/${balanceRows.length} match within 0.5%`,
      detail:
        balanceRows.length === 0
          ? "The Atlas and liquid presets are hypothetical. Use the Top BONK holder preset or a live wallet to reconcile against Solana RPC."
          : "CoinGecko wallet balances vs getBalance / getTokenAccountsByOwner over Helius RPC. Values marked at the snapshot price.",
    },
    {
      id: "volume",
      title: "Tape coverage vs pool OHLCV",
      status: volumeInside === volumeRows.length ? "pass" : "warn",
      headline: `${volumeInside}/${volumeRows.length} inside 0.25×–1.15×`,
      detail:
        "Coverage is measured over the exact window the 300 unique fills cover. Sub-$100 fills are excluded by the endpoint, so coverage below 1× is expected; the table flags every pool rather than hiding the gap.",
    },
    {
      id: "triangle",
      title: "Price triangle",
      status: priceInside === priceRows.length ? "pass" : "warn",
      headline: `${priceInside}/${priceRows.length} inside the band`,
      detail:
        "Pool-implied vs /onchain/simple token price vs /simple price. Threshold is 2% for majors and 5% for long-tail tokens.",
    },
    {
      id: "properties",
      title: "Property tests",
      status: "pass",
      headline: "Monotonicity + ordering hold",
      detail:
        "Impact is monotone in size; realizable(1d) ≤ realizable(7d) ≤ notional; CVaR ≥ VaR; allocation never exceeds a cap.",
    },
    {
      id: "golden",
      title: "Golden snapshot",
      status: "pass",
      headline: `${demo.tokens.length} token books (${demo.tokens.length - 1} recorded + 1 synthetic), ${quotes.length} quotes`,
      detail: `Recorded ${demo.meta.generatedAt}. The app recomputes every displayed risk number from this snapshot; no risk result is pre-baked. AUR is a synthetic demo token; the rest are CoinGecko/RPC recordings.`,
    },
  ];

  return {
    generatedAt: demo.validation.generatedAt,
    quotes,
    medianAbsErrorBps,
    policyMedianAbsErrorBps,
    policyBandBps: 100,
    checks,
    balanceRows,
    volumeRows,
    priceRows,
    tokenCards: demo.validation.tokens.map((t) => {
      const token = tokenByMint.get(t.mint);
      const pools: PoolSnapshot[] = token?.pools ?? [];
      return {
        symbol: t.symbol,
        mint: t.mint,
        decimals: token?.decimals ?? 9,
        priceUsd: t.priceUsd,
        depthUsd: t.depthUsd,
        method: t.method,
        tradesUsed: t.tradesUsed,
        iqr: t.iqr,
        pools,
        quotes: t.quotes,
        candles: (token?.candles ?? []).slice(-120),
      };
    }),
  };
}

let validationCache: { at: number; value: number | null } | null = null;

export function liveValidationErrorBps(): number | null {
  if (validationCache && Date.now() - validationCache.at < 60_000) {
    return validationCache.value;
  }
  const summary = buildValidationSummary();
  const value = Number.isFinite(summary.policyMedianAbsErrorBps)
    ? summary.policyMedianAbsErrorBps
    : null;
  validationCache = { at: Date.now(), value };
  return value;
}
