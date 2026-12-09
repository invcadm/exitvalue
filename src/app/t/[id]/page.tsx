import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowDownRight, ArrowUpRight, ExternalLink } from "lucide-react";
import { WaterfallChart } from "@/components/waterfall-chart";
import { HorizonLadder } from "@/components/treasury/horizon-ladder";
import { VerdictBanner } from "@/components/treasury/verdict-banner";
import { TokenTable } from "@/components/treasury/token-table";
import {
  AssumptionsCard,
  ConcentrationCard,
  CostCard,
  DataQualityCard,
  RunwayCard,
  VarCard,
} from "@/components/treasury/risk-cards";
import { Flag, Panel, SectionTitle } from "@/components/ui";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";
import { riskFor } from "@/lib/risk";
import { fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  try {
    const treasury = await loadTreasury(id);
    return { title: `${treasury.name} — exit dashboard` };
  } catch {
    return { title: "Treasury not found" };
  }
}

export default async function TreasuryDashboard({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const q = queryToParams(sp);
  let treasury;
  try {
    treasury = await loadTreasury(id, q.participation, q.burn, q.paths);
  } catch (err) {
    if (err instanceof TreasuryNotFoundError) {
      if (err.code === "upstream") throw err;
      notFound();
    }
    throw err;
  }
  const report = riskFor(treasury);
  const one = report.realizable["1"];
  const seven = report.realizable["7"];
  const thirty = report.realizable["30"];
  const top = report.tokens[0];
  const share = one.capacityUsd / Math.max(1, report.markedUsd);

  return (
    <div className="space-y-4">
      {/* hero */}
      <section className="grid overflow-hidden rounded-xl border border-line border-t-2 border-t-accent bg-panel shadow-[0_1px_2px_rgba(11,13,18,0.04),0_8px_24px_-12px_rgba(11,13,18,0.12)] lg:grid-cols-[1.35fr_0.65fr]">
        <div className="relative border-b border-line p-5 sm:p-6 lg:border-b-0 lg:border-r">
          <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_top_right,rgba(27,77,255,0.07),transparent_55%)]" />
          <div className="relative">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="eyebrow">Marked vs realizable</p>
              <div className="flex flex-wrap gap-1.5">
                <Flag>{treasury.holdings.length} holdings</Flag>
                <Flag tone="orange">{report.assumptions.participationPct}% participation</Flag>
                <Flag>{fmtUsd(report.runway.burnUsd)}/mo burn</Flag>
              </div>
            </div>

            <div className="mt-5 grid gap-5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
              <div>
                <p className="label">Notional / marked</p>
                <p className="mt-2 font-display text-[38px] leading-[0.9] tracking-[-0.055em] text-muted num sm:text-[48px]">
                  {fmtUsd(report.markedUsd)}
                </p>
                <p className="mt-2 text-[11px] text-faint">
                  Sum of {treasury.holdings.length} modeled holdings at CoinGecko prices.
                </p>
              </div>
              <div className="hidden pb-6 sm:block">
                <ArrowDownRight className="size-5 text-orange" />
              </div>
              <div>
                <p className="label text-orange">Realizable in 1 day</p>
                <p className="mt-2 font-display text-[46px] leading-[0.9] tracking-[-0.06em] text-orange num sm:text-[58px]">
                  {fmtUsd(one.realizableUsd)}
                </p>
                <p className="mt-2 text-[11px] text-muted">
                  {fmtPctRaw(share * 100, 1)} of marked can exit.{" "}
                  <span className="text-faint">{fmtPctRaw(one.haircutPct * 100, 1)} haircut on the exited slice.</span>
                </p>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-line pt-4 font-mono text-[10px] text-faint">
              <span>
                <span className="text-muted">{fmtUsd(seven.realizableUsd)}</span> 7d
              </span>
              <span>
                <span className="text-muted">{fmtUsd(thirty.realizableUsd)}</span> 30d
              </span>
              <span>
                full exit{" "}
                <span className="text-muted">
                  {report.daysToExitAll > 9000 ? ">30y" : `${report.daysToExitAll.toFixed(1)}d`}
                </span>
              </span>
              <span>
                top holding{" "}
                <span className="text-muted">
                  {top?.symbol} {top?.weightPct.toFixed(1)}%
                </span>
              </span>
              <Link href={`/t/${treasury.id}/liquidity`} className="ml-auto flex items-center gap-1 text-orange hover:underline">
                liquidity map <ArrowUpRight className="size-3" />
              </Link>
            </div>
          </div>
        </div>

        <div className="p-5 sm:p-6">
          <p className="label">What the market will pay</p>
          <div className="mt-4 space-y-3">
            {[
              { label: "1 day", value: one.realizableUsd, cap: one.capacityUsd, tone: "orange" },
              { label: "7 days", value: seven.realizableUsd, cap: seven.capacityUsd, tone: "amber" },
              { label: "30 days", value: thirty.realizableUsd, cap: thirty.capacityUsd, tone: "muted" },
            ].map((row) => {
              const pct = Math.min(100, (row.value / Math.max(1, report.markedUsd)) * 100);
              return (
                <div key={row.label}>
                  <div className="flex items-baseline justify-between">
                    <span className="font-mono text-[10px] uppercase tracking-[0.1em] text-faint">{row.label}</span>
                    <span className={`font-mono text-[12px] num ${row.tone === "orange" ? "text-orange" : row.tone === "amber" ? "text-amber" : "text-ink"}`}>
                      {fmtUsdExact(row.value)}
                    </span>
                  </div>
                  <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-line">
                    <div
                      className={row.tone === "orange" ? "h-full bg-orange" : row.tone === "amber" ? "h-full bg-amber" : "h-full bg-muted"}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
          <div className="mt-5 rounded border border-line bg-bg/50 p-3">
            <p className="label">Full exit at {report.assumptions.participationPct}%</p>
            <p className="mt-1.5 font-mono text-[11px] text-muted">
              {report.fullyExitable30d
                ? "Fully exitable within 30 days."
                : "Not fully exitable within 30 days. The model says so instead of inventing a number."}
            </p>
          </div>
          <Link href={`/t/${treasury.id}/memo`} className="btn mt-4 w-full justify-between">
            Sign the risk memo <ExternalLink className="size-3" />
          </Link>
        </div>
      </section>

      <VerdictBanner report={report} />
      <HorizonLadder report={report} />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="min-w-0 space-y-4">
          <Panel className="p-4 sm:p-5">
            <div className="flex flex-wrap items-end justify-between gap-3">
              <SectionTitle
                eyebrow="The gap"
                title="Where the marked value goes"
                sub="The 1-day waterfall. “Not exitable” is the share of the position that does not fit through the pools at the participation cap."
              />
              <span className="pill pill-orange">1d horizon</span>
            </div>
            <WaterfallChart steps={report.waterfall} height={320} />
            <div className="grid gap-2 border-t border-line pt-4 sm:grid-cols-4">
              {[
                ["Price impact", one.impactUsd],
                ["Pool fees", one.feeUsd],
                ["Priority", one.priorityUsd],
                ["Fixed tx", one.fixedUsd],
              ].map(([label, value]) => (
                <div key={label as string}>
                  <p className="label">{label}</p>
                  <p className="mt-1 font-mono text-[12px] num text-muted">{fmtUsdExact(value as number)}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel className="overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3.5">
              <div>
                <p className="label">Per-token exit</p>
                <p className="mt-0.5 text-[12px] text-muted">
                  Sorted by marked value. Exit half is the days to sell 50% at the participation cap.
                </p>
              </div>
              <div className="flex gap-1.5">
                <span className="pill">{report.tokens.filter((t) => t.flags.length === 0).length} clean</span>
                <span className="pill pill-amber">{report.tokens.filter((t) => t.flags.length > 0).length} flagged</span>
              </div>
            </div>
            <TokenTable report={report} />
          </Panel>

          <Panel className="p-4 sm:p-5">
            <SectionTitle
              eyebrow="Read this before the number"
              title="Assumptions and limits"
              sub="The model is deliberately boring: explicit inputs, explicit fallbacks, no hidden alpha."
            />
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              <div className="space-y-2.5 text-[12px] leading-relaxed text-muted">
                <p>
                  <span className="text-ink">Depth.</span> Effective constant-product depth is
                  calibrated from the 7-day tape when at least 50 fills are usable. Otherwise the
                  pool reserve is used and labeled. Concentrated liquidity is approximated, not
                  modeled tick by tick.
                </p>
                <p>
                  <span className="text-ink">Capacity.</span> The participation cap is{" "}
                  {report.assumptions.participationPct}% of hourly volume, not trailing
                  24-hour volume. It scales linearly with the horizon. A larger position does not
                  get a better price because you are in a hurry.
                </p>
                <p>
                  <span className="text-ink">VaR.</span> Historical daily closes, 90-day window.
                  Scenarios are explicit shocks, not probabilities. The model does not forecast.
                </p>
              </div>
              <div className="space-y-2.5 text-[12px] leading-relaxed text-muted">
                <p>
                  <span className="text-ink">Stables.</span> Treated at par minus 2 bps and not
                  volume-capped. A depeg is a stress scenario, not a base-case assumption.
                </p>
                <p>
                  <span className="text-ink">Unresolved tokens.</span> Tokens with no pool data are
                  marked but excluded from the exit simulation. They remain in the data-quality
                  panel.
                </p>
                <p>
                  <span className="text-ink">No advice.</span> Read-only. The memo signature is an
                  audit receipt for the text, not an instruction to trade.
                </p>
              </div>
            </div>
          </Panel>
        </div>

        <aside className="space-y-3">
          <ConcentrationCard report={report} />
          <VarCard report={report} />
          <RunwayCard report={report} />
          <CostCard report={report} />
          <AssumptionsCard report={report} />
        </aside>
      </div>

      <DataQualityCard report={report} />
    </div>
  );
}
