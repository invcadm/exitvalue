import "server-only";
import crypto from "node:crypto";
import bs58 from "bs58";
import nacl from "tweetnacl";
import { PublicKey } from "@solana/web3.js";
import { fmtPctRaw, fmtUsdExact } from "@/lib/format";
import type { RiskReport, TreasurySnapshot, ValidationSummary } from "@/lib/types";

function ruleLine(pass: boolean, level: string, label: string, detail: string): string {
  return `- [${pass ? "PASS" : "FAIL"}] ${level.toUpperCase()} ${label} — ${detail}`;
}

export function buildMemo(
  treasury: TreasurySnapshot,
  report: RiskReport,
  validation: ValidationSummary,
): string {
  const one = report.realizable["1"];
  const three = report.realizable["3"];
  const seven = report.realizable["7"];
  const thirty = report.realizable["30"];
  const top = report.tokens[0];
  const lines: string[] = [
    "EXITVALUE RISK MEMO v1",
    "================================",
    `Treasury: ${treasury.name}`,
    `Treasury id: ${treasury.id}`,
    treasury.address ? `Address: ${treasury.address}` : "Address: n/a (hypothetical treasury)",
    `As of: ${new Date(report.generatedAt).toISOString()}`,
    `Data: CoinGecko Onchain API${treasury.source === "hypothetical" ? " (recorded snapshot)" : ""}`,
    `Verdict: ${report.verdict.level.toUpperCase()} — ${report.verdict.headline}`,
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
    `Top holding:             ${report.concentration.topTokenSymbol} ${report.concentration.topTokenPct.toFixed(1)}% of marked`,
    `Largest long-tail:       ${report.concentration.topLongtailSymbol} ${report.concentration.topLongtailPct.toFixed(1)}% of marked`,
    `Own share of top pool:   ${report.concentration.topPoolSharePct.toFixed(1)}% (${report.concentration.topPoolTokenSymbol})`,
    `Top-40 holders:          ${report.concentration.top40Known ? `${report.concentration.top40HolderPct.toFixed(1)}% (${report.concentration.top40TokenSymbol})` : "n/a"}`,
    `HHI / effective N:       ${report.concentration.hhi.toFixed(3)} / ${report.concentration.effectiveN.toFixed(2)}`,
    "",
    "HISTORICAL RISK",
    "---------------",
    `Observations:            ${report.var.observations} daily closes`,
    `1-day VaR95:             ${fmtPctRaw(report.var.var95Pct * 100, 2)}  (${fmtUsdExact(report.var.var95Usd)})`,
    `1-day CVaR95:            ${fmtPctRaw(report.var.cvar95Pct * 100, 2)}  (${fmtUsdExact(report.var.cvar95Usd)})`,
    `Worst 7-day window:      ${fmtPctRaw(report.var.worst7dPct * 100, 2)}`,
    `Annualised vol:          ${fmtPctRaw(report.var.volAnnualPct * 100, 1)}`,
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
    ...report.verdict.rules.map((r) => ruleLine(r.pass, r.level, r.label, r.detail)),
    "",
    "ASSUMPTIONS",
    "-----------",
    `Participation cap:       ${report.assumptions.participationPct}% of median hourly volume`,
    `Priority cost:           ${report.assumptions.priorityBps} bps`,
    `Fixed cost:              ${fmtUsdExact(report.assumptions.fixedTxCostUsd)} per token`,
    `VaR confidence:          ${fmtPctRaw(report.assumptions.varConfidence * 100, 0)}`,
    `Bootstrap:               ${report.runway.paths.toLocaleString()} paths, ${report.assumptions.bootstrapBlockDays}-day blocks`,
    "Depth is calibrated from recent fills where the tape supports it; otherwise the pool reserve is used and labeled.",
    "Concentrated liquidity is approximated as effective constant-product depth. IQR is shown in the validation panel.",
    "",
    "VALIDATION",
    "----------",
    `Jupiter median error:    ${validation.policyMedianAbsErrorBps.toFixed(0)} bps at policy sizes; ${validation.medianAbsErrorBps.toFixed(0)} bps across all sizes`,
    `Quotes checked:          ${validation.quotes.length}`,
    `Balance reconciliation:  ${validation.balanceRows.filter((r) => r.status === "match").length}/${validation.balanceRows.length} within 0.5%`,
    `Price triangle:          ${validation.priceRows.filter((r) => r.status === "pass").length}/${validation.priceRows.length} inside band`,
    "",
    "TOP HOLDINGS",
    "------------",
    ...report.tokens
      .slice(0, 8)
      .map(
        (t) =>
          `- ${t.symbol}: ${fmtUsdExact(t.valueUsd)} marked, ${t.weightPct.toFixed(1)}% of treasury, ${t.ownPoolSharePct.toFixed(1)}% of ${t.topPoolName}, ${t.daysToExitHalf > 9000 ? ">30y" : `${t.daysToExitHalf.toFixed(1)}d`} to exit half`,
      ),
    "",
    `Top holding: ${top?.symbol ?? "—"}`,
    "",
    "DISCLAIMER",
    "----------",
    "Read-only risk estimate. No transactions, no custody, no funds moved. Not investment advice.",
    "Values are model outputs, not executable quotes. The signature is an audit receipt for this memo, not an approval to trade.",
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
