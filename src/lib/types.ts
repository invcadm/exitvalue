export type RiskLevel = "red" | "amber" | "green" | "na";

export type TokenCategory = "stable" | "sol" | "major" | "longtail";

export type Candle = {
  /** Unix seconds, hour bucket. */
  t: number;
  /** Close in USD. */
  c: number;
  /** Volume in USD. */
  v: number;
};

export type Calibration = {
  method: "tape" | "reserve" | "stable";
  tradesUsed: number;
  depthUsd: number;
  q1Usd?: number;
  q3Usd?: number;
  medianHaircutBps?: number;
  note: string;
};

export type PoolSnapshot = {
  id: string;
  dex: string;
  name: string;
  pair: string;
  baseSymbol: string;
  quoteSymbol: string;
  /** Total pool reserve in USD. */
  reserveUsd: number;
  /** Quote-side reserve in USD. */
  quoteReserveUsd: number;
  /** Base token reserve. */
  tokenReserve: number;
  priceUsd: number;
  feeBps: number;
  volume24hUsd: number;
  medianHourlyVolumeUsd: number;
  /** Whether the hourly volume above is a median or a 24h mean. */
  volumeBasis?: "median" | "mean";
  createdAt?: string;
  clmm: boolean;
  /** Effective USD depth used by the constant-product approximation. */
  depthUsd: number;
  calibration: Calibration;
};

export type PriceTriangle = {
  poolUsd: number;
  onchainUsd: number;
  simpleUsd: number;
  maxDivergencePct: number;
};

export type VolumeReconciliation = {
  windowDays: number;
  tradesUsd: number;
  ohlcvUsd: number;
  ratio: number;
  trades: number;
  note: string;
};

export type TokenSnapshot = {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  priceUsd: number;
  coingeckoId?: string;
  category: TokenCategory;
  marketCapUsd?: number;
  fdvUsd?: number;
  imageUrl?: string;
  change24hPct?: number;
  top10HolderPct?: number;
  top40HolderPct?: number;
  holderCount?: number;
  pools: PoolSnapshot[];
  /** Hourly closes, oldest first. */
  candles: Candle[];
  priceTriangle: PriceTriangle;
  volumeReconciliation: VolumeReconciliation;
  flagged: string[];
};

export type Holding = {
  mint: string;
  symbol: string;
  name: string;
  amount: number;
  priceUsd: number;
  valueUsd: number;
  change24hPct?: number;
  token: TokenSnapshot;
};

export type Assumptions = {
  participationPct: number;
  priorityBps: number;
  fixedTxCostUsd: number;
  varConfidence: number;
  bootstrapPaths: number;
  bootstrapBlockDays: number;
  runwayMonths: number;
};

export type ReconciliationRow = {
  symbol: string;
  mint: string;
  coingecko: number;
  rpc: number;
  diffPct: number;
  valueUsd: number;
  status: "match" | "diff" | "unresolved";
  note?: string;
};

export type TreasurySnapshot = {
  id: string;
  name: string;
  kind: "preset" | "live";
  source: "fixture" | "hypothetical" | "coingecko";
  address?: string;
  description: string;
  fetchedAt: string;
  totalValueUsd: number;
  holdings: Holding[];
  burnUsd: number;
  assumptions: Assumptions;
  notes: string[];
  reconciliation?: ReconciliationRow[];
  reconciliationAt?: string;
  other?: { count: number; valueUsd: number };
  warnings: string[];
};

export type ExitLeg = {
  tokenMint: string;
  symbol: string;
  poolId: string;
  poolName: string;
  dex: string;
  notionalUsd: number;
  capUsd: number;
  capped: boolean;
  impactBps: number;
  feeBps: number;
  priorityBps: number;
  outUsd: number;
};

export type HorizonExit = {
  horizonDays: number;
  requestedUsd: number;
  /** Notional actually sold in this horizon, not the unused policy cap. */
  capacityUsd: number;
  realizableUsd: number;
  haircutUsd: number;
  haircutPct: number;
  impactUsd: number;
  feeUsd: number;
  priorityUsd: number;
  fixedUsd: number;
  fullyExitable: boolean;
  legs: ExitLeg[];
  tokenCapacity: Record<string, number>;
};

export type TokenExit = {
  mint: string;
  symbol: string;
  name: string;
  valueUsd: number;
  priceUsd: number;
  amount: number;
  weightPct: number;
  category: TokenCategory;
  ownPoolSharePct: number;
  topPoolName: string;
  topPoolReserveUsd: number;
  marketCapUsd?: number;
  top40HolderPct?: number;
  top10HolderPct?: number;
  sparkline: number[];
  exits: Record<string, HorizonExit>;
  daysToExitHalf: number;
  daysToExitFull: number;
  flags: string[];
};

export type VarContribution = {
  symbol: string;
  mint: string;
  weightPct: number;
  beta: number;
  componentUsd: number;
  componentPct: number;
  standalonePct: number;
};

export type VarResult = {
  windowDays: number;
  observations: number;
  /** False when there are fewer than 10 aligned daily observations. */
  available: boolean;
  confidence: number;
  var95Pct: number;
  cvar95Pct: number;
  var95Usd: number;
  cvar95Usd: number;
  worst7dPct: number;
  worst7dUsd: number;
  volAnnualPct: number;
  contributions: VarContribution[];
  series: { t: number; value: number; drawdown: number }[];
};

export type RunwayFanPoint = {
  month: number;
  p10: number;
  p50: number;
  p90: number;
};

export type RunwayResult = {
  burnUsd: number;
  stableUsd: number;
  riskyUsd: number;
  monthsP10: number;
  monthsP50: number;
  monthsP90: number;
  monthsDeterministic: number;
  fan: RunwayFanPoint[];
  paths: number;
  note: string;
};

export type VerdictRule = {
  id: string;
  level: Exclude<RiskLevel, "na">;
  pass: boolean;
  available: boolean;
  label: string;
  detail: string;
  inputs: Record<string, string | number | boolean>;
};

export type Verdict = {
  level: Exclude<RiskLevel, "na">;
  headline: string;
  rules: VerdictRule[];
};

export type WaterfallStep = {
  key: string;
  label: string;
  value: number;
  kind: "start" | "negative" | "end";
  note: string;
};

export type ConcentrationResult = {
  hhi: number;
  effectiveN: number;
  topTokenPct: number;
  topTokenSymbol: string;
  topLongtailPct: number;
  topLongtailSymbol: string;
  topPoolSharePct: number;
  topPoolTokenSymbol: string;
  top40HolderPct: number;
  top40TokenSymbol: string;
  top40Known: boolean;
};

export type ValidationQuote = {
  tokenSymbol: string;
  mint: string;
  sizeUsd: number;
  jupiterImpactBps: number;
  modelImpactBps: number;
  errorBps: number;
  outUsd: number;
  routes: number;
};

export type ValidationCheck = {
  id: string;
  title: string;
  status: "pass" | "warn" | "fail" | "info";
  headline: string;
  detail: string;
};

export type ValidationSummary = {
  generatedAt: string;
  quotes: ValidationQuote[];
  medianAbsErrorBps: number;
  policyMedianAbsErrorBps: number;
  policyBandBps: number;
  checks: ValidationCheck[];
  balanceRows: ReconciliationRow[];
  volumeRows: { symbol: string; ratio: number; tradesUsd: number; ohlcvUsd: number; note: string }[];
  priceRows: { symbol: string; pool: number; onchain: number; simple: number; maxDivergencePct: number; status: string }[];
  tokenCards: {
    symbol: string;
    mint: string;
    decimals: number;
    priceUsd: number;
    depthUsd: number;
    method: string;
    tradesUsed: number;
    iqr: string;
    pools: PoolSnapshot[];
    quotes: { sizeUsd: number; jupiterImpactBps: number; outUsd: number; routes: number }[];
    candles: Candle[];
  }[];
};

export type RiskReport = {
  treasuryId: string;
  generatedAt: string;
  assumptions: Assumptions;
  markedUsd: number;
  realizable: Record<string, HorizonExit>;
  tokens: TokenExit[];
  concentration: ConcentrationResult;
  var: VarResult;
  runway: RunwayResult;
  verdict: Verdict;
  waterfall: WaterfallStep[];
  daysToExitAll: number;
  fullyExitable30d: boolean;
  validationErrorBps: number | null;
  warnings: string[];
};

export type StressShocks = {
  solPct: number;
  longtailPct: number;
  stableDepegPct: number;
  burnMultiplier: number;
  participationPct: number;
};

export type StressModel = {
  burnUsd: number;
  stableUsd: number;
  riskyUsd: number;
  assumptions: Assumptions;
  tokens: {
    mint: string;
    symbol: string;
    category: TokenCategory;
    valueUsd: number;
    priceUsd: number;
    amount: number;
    pools: {
      id: string;
      name: string;
      dex: string;
      depthUsd: number;
      feeBps: number;
      medianHourlyVolumeUsd: number;
      reserveUsd: number;
    }[];
  }[];
  baseRunwayMonths: number;
  baseFan: RunwayFanPoint[];
  baseDeterministicMonths: number;
  baseRealizable1d: number;
  baseRealizable7d: number;
  baseRealizable30d: number;
};

export type MemoPayload = {
  treasuryId: string;
  memo: string;
  memoHash: string;
  signer: string;
  signature: string;
  wallet?: string;
  createdAt: number;
  verified: boolean;
};
