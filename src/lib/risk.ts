import "server-only";
import { computeRisk } from "@/lib/engine/portfolio";
import { liveValidationErrorBps } from "@/lib/fixtures";
import type { RiskReport, TreasurySnapshot } from "@/lib/types";

export function riskFor(treasury: TreasurySnapshot): RiskReport {
  const validationError = treasury.kind === "preset" ? liveValidationErrorBps() : null;
  return computeRisk(treasury, treasury.assumptions, validationError);
}
