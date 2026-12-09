import "server-only";
import crypto from "node:crypto";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";
import { fmtPctRaw, fmtUsdExact } from "@/lib/format";
import type { RiskReport, TreasurySnapshot, ValidationSummary } from "@/lib/types";

function cleanText(value: unknown, max = 160): string {
  return String(value ?? "")
    .replace(/[\u0000-\u001F\u007F]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function ruleLine(
  pass: boolean,
  level: string,
  available: boolean,
  label: string,
  detail: string,
): string {
  const status = !available ? "N/A" : pass ? "PASS" : "FAIL";
  return `- [${status}] ${level.toUpperCase()} ${cleanText(label, 120)} — ${cleanText(detail, 400)}`;
}

export function buildMemo(
  treasury: TreasurySnapshot,
  report: RiskReport,
  validation: ValidationSummary | null,
): string {
  const one = report.realizable["1"];
  const three = report.realizable["3"];
  const seven = report.realizable["7"];
  const thirty = report.realizable["30"];
  const ranked = [...report.tokens].sort((a, b) => b.valueUsd - a.valueUsd);
  const priceRows = treasury.holdings.map((h) => ({
    pass:
      h.token.priceTriangle.maxDivergencePct <=
      (h.token.category === "longtail" ? 5 : 2),
  }));
  const pricePass = priceRows.filter((r) => r.pass).length;
  const balanceMatches = (treasury.reconciliation ?? []).filter((r) => r.status === "match").length;
  const balanceTotal = (treasury.reconciliation ?? []).length;
  const asOf = Number.isNaN(new Date(treasury.fetchedAt).getTime())
    ? report.generatedAt
    : treasury.fetchedAt;
  const lines: string[] = [
    "EXITVALUE RISK MEMO v1",
    "================================",
    `Treasury: ${cleanText(treasury.name, 120)}`,
    `Treasury id: ${cleanText(treasury.id, 80)}`,
    treasury.address
      ? `Address: ${cleanText(treasury.address, 80)}`
      : "Address: n/a (hypothetical treasury)",
    `As of: ${new Date(asOf).toISOString()}`,
    `Data: CoinGecko Onchain API${treasury.source === "hypothetical" ? " (recorded snapshot)" : ""}`,
    `Verdict: ${report.verdict.level.toUpperCase()} — ${cleanText(report.verdict.headline, 400)}`,
    "",
    "EXIT VALUE",
    "----------",
    `Marked value:            ${fmtUsdExact(report.markedUsd)}`,
    `Realizable in 1 day:     ${fmtUsdExact(one.realizableUsd)}  (capacity ${fmtUsdExact(one.capacityUsd)})`,
    `Realizable in 3 days:    ${fmtUsdExact(three.realizableUsd)}  (capacity ${fmtUsdExact(three.capacityUsd)})`,
    `Realizable in 7 days:    ${fmtUsdExact(seven.realizableUsd)}  (capacity ${fmtUsdExact(seven.capacityUsd)})`,
    `Realizable in 30 days:   ${fmtUsdExact(thirty.realizableUsd)}  (capacity ${fmtUsdExact(thirty.capacityUsd)})`,
    `Fully exitable in 30d:   ${report.fullyExitable30d ? "yes" : "no"}`,
    "",
    "CONCENTRATION",
    "-------------",
    `Top holding:             ${cleanText(report.concentration.topTokenSymbol, 40)} ${report.concentration.topTokenPct.toFixed(1)}% of marked`,
    `Largest long-tail:       ${cleanText(report.concentration.topLongtailSymbol, 40)} ${report.concentration.topLongtailPct.toFixed(1)}% of marked`,
    `Own share of top pool:   ${report.concentration.topPoolSharePct.toFixed(1)}% (${cleanText(report.concentration.topPoolTokenSymbol, 40)})`,
    `Top-40 holders:          ${report.concentration.top40Known ? `${report.concentration.top40HolderPct.toFixed(1)}% (${cleanText(report.concentration.top40TokenSymbol, 40)})` : "n/a"}`,
    `HHI / effective N:       ${report.concentration.hhi.toFixed(3)} / ${report.concentration.effectiveN.toFixed(2)}`,
    "",
    "HISTORICAL RISK",
    "---------------",
    `Observations:            ${report.var.observations} daily closes`,
    `1-day VaR95:             ${report.var.available ? `${fmtPctRaw(report.var.var95Pct * 100, 2)}  (${fmtUsdExact(report.var.var95Usd)})` : "n/a (insufficient history)"}`,
    `1-day CVaR95:            ${report.var.available ? `${fmtPctRaw(report.var.cvar95Pct * 100, 2)}  (${fmtUsdExact(report.var.cvar95Usd)})` : "n/a"}`,
    `Worst 7-day window:      ${report.var.available ? fmtPctRaw(report.var.worst7dPct * 100, 2) : "n/a"}`,
    `Annualised vol:          ${report.var.available ? fmtPctRaw(report.var.volAnnualPct * 100, 1) : "n/a"}`,
    "VaR is historical, not a forecast. Scenario shocks are explicit, not probabilities.",
    "",
    "RUNWAY",
    "------",
    `Monthly burn:            ${fmtUsdExact(report.runway.burnUsd)}`,
    `Stable bucket:           ${fmtUsdExact(report.runway.stableUsd)}`,
    `Runway p10/p50/p90:      ${report.runway.monthsP10.toFixed(1)} / ${report.runway.monthsP50.toFixed(1)} / ${report.runway.monthsP90.toFixed(1)} months`,
    `Deterministic runway:    ${report.runway.monthsDeterministic.toFixed(1)} months`,
    report.runway.note,
    "",
    "VERDICT RULES",
    "-------------",
    ...report.verdict.rules.map((r) =>
      ruleLine(r.pass, r.level, r.available, r.label, r.detail),
    ),
    "",
    "ASSUMPTIONS",
    "-----------",
    `Participation cap:       ${report.assumptions.participationPct}% of hourly volume (median where available)`,
    `Priority cost:           ${report.assumptions.priorityBps} bps`,
    `Fixed cost:              $${report.assumptions.fixedTxCostUsd.toFixed(2)} per token`,
    `VaR confidence:          ${fmtPctRaw(report.assumptions.varConfidence * 100, 0)}`,
    `Bootstrap:               ${report.runway.paths.toLocaleString()} paths, ${report.assumptions.bootstrapBlockDays}-day blocks`,
    "Depth is calibrated from recent fills where the tape supports it; otherwise the pool reserve is used and labeled.",
    "Concentrated liquidity is approximated as effective constant-product depth. IQR is shown in the validation panel.",
    "",
    "VALIDATION",
    "----------",
    validation
      ? `Jupiter median error:    ${validation.policyMedianAbsErrorBps.toFixed(0)} bps at policy sizes; ${validation.medianAbsErrorBps.toFixed(0)} bps across all sizes (committed demo validation)`
      : "Jupiter median error:    n/a (live snapshot has no per-treasury Jupiter cross-check)",
    `Quotes checked:          ${validation ? validation.quotes.length : "n/a"}`,
    `Balance reconciliation:  ${balanceTotal > 0 ? `${balanceMatches}/${balanceTotal} within 0.5%` : "n/a (no RPC rows)"}`,
    `Price triangle:          ${pricePass}/${priceRows.length} inside band`,
    "",
    "TOP HOLDINGS",
    "------------",
    ...ranked
      .slice(0, 8)
      .map(
        (t) =>
          `- ${cleanText(t.symbol, 40)}: ${fmtUsdExact(t.valueUsd)} marked, ${t.weightPct.toFixed(1)}% of treasury, ${t.ownPoolSharePct.toFixed(1)}% of ${cleanText(t.topPoolName, 80)}, ${t.daysToExitHalf > 9000 ? ">30y" : `${t.daysToExitHalf.toFixed(1)}d`} to exit half`,
      ),
    "",
    `Top holding: ${cleanText(report.concentration.topTokenSymbol, 40)} ${report.concentration.topTokenPct.toFixed(1)}% of marked`,
    "",
    "DISCLAIMER",
    "----------",
    "Read-only risk estimate. No transactions, no custody, no funds moved. Not investment advice.",
    "Values are model outputs, not executable quotes. The signature is an audit receipt for this memo, not an approval to trade, and it does not prove control of the treasury.",
  ];
  return lines.join("\n");
}

export function hashMemo(memo: string): string {
  return crypto.createHash("sha256").update(memo, "utf8").digest("hex");
}

export function verifyMemoSignature(input: {
  memo: string;
  signature: string;
  signer: string;
}): boolean {
  try {
    const signerKey = new PublicKey(input.signer);
    if (signerKey.toBase58() !== input.signer) return false;
    const signature = bs58.decode(input.signature);
    const signerBytes = signerKey.toBytes();
    if (signature.length !== 64 || signerBytes.length !== 32) return false;
    return nacl.sign.detached.verify(
      new TextEncoder().encode(input.memo),
      new Uint8Array(signature),
      new Uint8Array(signerBytes),
    );
  } catch {
    return false;
  }
}
