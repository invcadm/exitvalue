import type { Metadata } from "next";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  CircleHelp,
  FlaskConical,
  XCircle,
} from "lucide-react";
import { LiveJupiterCheck } from "@/components/treasury/live-jupiter-check";
import { ValidationScatter } from "@/components/treasury/validation-scatter";
import { DataRow, Flag, MiniBar, Panel, SectionTitle } from "@/components/ui";
import { buildValidationSummary } from "@/lib/fixtures";
import { fmtBps, fmtPctRaw, fmtUsd } from "@/lib/format";
import type { ValidationCheck } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Validation" };

function CheckIcon({ status }: { status: ValidationCheck["status"] }) {
  if (status === "pass") return <CheckCircle2 className="size-4 text-green" />;
  if (status === "warn") return <AlertTriangle className="size-4 text-amber" />;
  if (status === "fail") return <XCircle className="size-4 text-red" />;
  return <CircleHelp className="size-4 text-muted" />;
}

function statusTone(status: ValidationCheck["status"]): "green" | "amber" | "red" | "neutral" {
  return status === "pass" ? "green" : status === "warn" ? "amber" : status === "fail" ? "red" : "neutral";
}

export default function ValidationPage() {
  const v = buildValidationSummary();
  const passed = v.checks.filter((c) => c.status === "pass").length;
  const warned = v.checks.filter((c) => c.status === "warn").length;
  const balanceMatches = v.balanceRows.filter((r) => r.status === "match").length;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <SectionTitle
          eyebrow="How we know"
          title="The numbers are the product"
          sub="This page is generated from the same recorded snapshot the cockpit uses. It shows the checks that passed, the ones that did not, and the exact reason."
        />
        <div className="flex flex-wrap gap-2">
          <span className="pill pill-green">{passed} pass</span>
          <span className={`pill ${warned ? "pill-amber" : ""}`}>{warned} warn</span>
          <span className="pill">{v.quotes.length} Jupiter quotes</span>
        </div>
      </div>

      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { label: "Jupiter median error", value: fmtBps(v.policyMedianAbsErrorBps), sub: `policy sizes · ${fmtBps(v.medianAbsErrorBps)} all sizes`, tone: v.policyMedianAbsErrorBps <= 100 ? "text-green" : "text-amber" },
          { label: "Balance reconciliation", value: `${balanceMatches}/${v.balanceRows.length}`, sub: "CoinGecko vs Solana RPC", tone: v.balanceRows.length && balanceMatches === v.balanceRows.length ? "text-green" : "text-muted" },
          { label: "Price triangle", value: `${v.priceRows.filter((r) => r.status === "pass").length}/${v.priceRows.length}`, sub: "inside 2% / 5% band", tone: "text-green" },
          { label: "Snapshot", value: new Date(v.generatedAt).toISOString().slice(0, 10), sub: "recorded fixture, no key", tone: "text-muted" },
        ].map((c) => (
          <Panel key={c.label} className="p-4">
            <p className="label">{c.label}</p>
            <p className={`mt-3 font-display text-2xl leading-none tracking-[-0.05em] num ${c.tone}`}>{c.value}</p>
            <p className="mt-1.5 text-[10px] text-faint">{c.sub}</p>
          </Panel>
        ))}
      </div>

      <div className="grid gap-2 md:grid-cols-2 lg:grid-cols-4">
        {v.checks.map((c) => (
          <div key={c.id} className="rounded-lg border border-line bg-panel p-3.5">
            <div className="flex items-start justify-between gap-2">
              <CheckIcon status={c.status} />
              <Flag tone={statusTone(c.status)}>{c.status}</Flag>
            </div>
            <p className="mt-3 font-mono text-[10px] leading-tight text-ink">{c.title}</p>
            <p className="mt-1 font-display text-lg leading-tight tracking-[-0.03em]">{c.headline}</p>
            <p className="mt-2 text-[10px] leading-relaxed text-faint">{c.detail}</p>
          </div>
        ))}
      </div>

      <Panel className="p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="label">Model vs Jupiter</p>
            <p className="mt-1 text-[12px] text-muted">
              Each point is a live quote at 5k / 10k / 25k / 50k / 100k / 250k. Log axes: large
              sizes move impact by orders of magnitude. The dashed line is perfect agreement.
            </p>
          </div>
          <div className="flex gap-1.5">
            <span className="pill pill-green">median {fmtBps(v.policyMedianAbsErrorBps)}</span>
            <span className="pill">band {v.policyBandBps} bps</span>
          </div>
        </div>
        <div className="mt-3">
          <ValidationScatter quotes={v.quotes} />
        </div>
        <div className="mt-2 overflow-x-auto">
          <table className="table">
            <thead>
              <tr>
                <th>Token</th>
                <th className="text-right">Size</th>
                <th className="text-right">Jupiter impact</th>
                <th className="text-right">Model impact (gross)</th>
                <th className="text-right">Error</th>
                <th className="text-right">Jupiter out</th>
                <th className="text-right">Routes</th>
              </tr>
            </thead>
            <tbody>
              {v.quotes.map((q) => (
                <tr key={`${q.tokenSymbol}-${q.sizeUsd}`}>
                  <td className="font-mono text-[11px]">{q.tokenSymbol}</td>
                  <td className="text-right font-mono text-[10px]">{fmtUsd(q.sizeUsd)}</td>
                  <td className="text-right font-mono text-[10px]">{fmtBps(q.jupiterImpactBps)}</td>
                  <td className="text-right font-mono text-[10px]">{fmtBps(q.modelImpactBps)}</td>
                  <td className={`text-right font-mono text-[10px] ${Math.abs(q.errorBps) <= 100 ? "text-green" : Math.abs(q.errorBps) <= 500 ? "text-amber" : "text-red"}`}>
                    {q.errorBps > 0 ? "+" : ""}{q.errorBps.toFixed(0)} bps
                  </td>
                  <td className="text-right font-mono text-[10px] text-muted">{fmtUsd(q.outUsd)}</td>
                  <td className="text-right font-mono text-[10px] text-faint">{q.routes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="mt-3 text-[10px] leading-relaxed text-faint">
          Jupiter&apos;s <span className="font-mono text-muted">priceImpactPct</span> excludes LP
          fees, so the model impact here is gross of fees; the exit model charges fees separately.
          The model is not used as an executable quote. At large sizes, routing and concentrated
          liquidity make any constant-product approximation diverge; the panel widens the band and
          the verdict turns amber if the policy-size median leaves it.
        </p>
      </Panel>

      <LiveJupiterCheck
        tokens={v.tokenCards.map((t) => ({
          symbol: t.symbol,
          mint: t.mint,
          decimals: t.decimals,
          priceUsd: t.priceUsd,
          pools: t.pools,
        }))}
      />

      <div className="grid gap-4 lg:grid-cols-2">
        <Panel className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="label">Balance reconciliation</p>
              <p className="mt-1 text-[11px] text-muted">
                CoinGecko wallet balances vs Solana RPC. Read-only.
              </p>
            </div>
            <FlaskConical className="size-4 text-faint" />
          </div>
          {v.balanceRows.length ? (
            <div className="mt-3 overflow-x-auto">
              <table className="table">
                <thead>
                  <tr>
                    <th>Token</th>
                    <th className="text-right">CoinGecko</th>
                    <th className="text-right">RPC</th>
                    <th className="text-right">Diff</th>
                    <th className="text-right">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {v.balanceRows.map((r) => (
                    <tr key={`${r.mint}-${r.symbol}`}>
                      <td className="font-mono text-[10px]">{r.symbol}</td>
                      <td className="text-right font-mono text-[9px]">{r.coingecko.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                      <td className="text-right font-mono text-[9px]">{r.rpc.toLocaleString(undefined, { maximumFractionDigits: 2 })}</td>
                      <td className="text-right font-mono text-[9px]">{r.diffPct.toFixed(3)}%</td>
                      <td className="text-right">
                        <Flag tone={r.status === "match" ? "green" : "amber"}>{r.status}</Flag>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="mt-4 rounded border border-dashed border-line2 px-3 py-4 text-[11px] text-faint">
              This treasury is hypothetical. Use the Top BONK holder preset or a live wallet to see
              the RPC table.
            </p>
          )}
        </Panel>

        <Panel className="p-4 sm:p-5">
          <p className="label">Tape coverage vs OHLCV</p>
          <p className="mt-1 text-[11px] text-muted">
            Same window, top pool. Coverage below 1× is expected because the endpoint excludes
            fills below $100.
          </p>
          <div className="mt-3 space-y-2">
            {v.volumeRows.slice(0, 8).map((r) => {
              const inside = r.ratio >= 0.25 && r.ratio <= 1.15;
              return (
                <div key={r.symbol}>
                  <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                    <span className="text-muted">{r.symbol}</span>
                    <span className={inside ? "text-green" : "text-amber"}>{r.ratio.toFixed(2)}×</span>
                    <span className="ml-auto text-faint">{fmtUsd(r.tradesUsd)} / {fmtUsd(r.ohlcvUsd)}</span>
                  </div>
                  <div className="mt-1">
                    <MiniBar value={Math.min(1.15, r.ratio)} max={1.15} tone={inside ? "green" : "amber"} height={3} />
                  </div>
                </div>
              );
            })}
          </div>
          <p className="mt-3 text-[9px] leading-relaxed text-faint">
            The ratio is over the exact window the 300 unique fills cover, not a fake 7-day total.
            The range API repeats its first page when paginated; duplicates are removed by transaction identity
            before any number is computed.
          </p>
        </Panel>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_0.8fr]">
        <Panel className="p-4 sm:p-5">
          <p className="label">Price triangle</p>
          <p className="mt-1 text-[11px] text-muted">
            Pool-implied vs /onchain/simple token price vs /simple price. Threshold: 2% majors, 5%
            long-tail.
          </p>
          <div className="mt-3 overflow-x-auto">
            <table className="table">
              <thead>
                <tr>
                  <th>Token</th>
                  <th className="text-right">Pool</th>
                  <th className="text-right">Onchain</th>
                  <th className="text-right">Simple</th>
                  <th className="text-right">Max div.</th>
                  <th className="text-right">Status</th>
                </tr>
              </thead>
              <tbody>
                {v.priceRows.map((r) => (
                  <tr key={r.symbol}>
                    <td className="font-mono text-[10px]">{r.symbol}</td>
                    <td className="text-right font-mono text-[9px] text-muted">{fmtUsd(r.pool, { digits: 6 })}</td>
                    <td className="text-right font-mono text-[9px] text-muted">{fmtUsd(r.onchain, { digits: 6 })}</td>
                    <td className="text-right font-mono text-[9px] text-muted">{fmtUsd(r.simple, { digits: 6 })}</td>
                    <td className="text-right font-mono text-[9px]">{fmtPctRaw(r.maxDivergencePct, 2)}</td>
                    <td className="text-right">
                      <Flag tone={r.status === "pass" ? "green" : "amber"}>{r.status}</Flag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[9px] leading-relaxed text-faint">
            AUR is a synthetic demo token; its pool, tape and price triangle are generated from a
            known depth. Every other row is recorded from CoinGecko or Solana RPC.
          </p>
        </Panel>

        <Panel className="p-4 sm:p-5">
          <p className="label">Reproduce it</p>
          <p className="mt-1 text-[11px] text-muted">
            The snapshot is committed. The tests and validation runner are part of the repo.
          </p>
          <pre className="dark-code mt-3 overflow-x-auto rounded-lg border border-ink p-3 font-mono text-[10px] leading-relaxed">
{`npm install
npm test
npm run validate
npm run build`}
          </pre>
          <div className="mt-3">
            <DataRow label="Unit tests" value="30 across 4 suites" />
            <DataRow label="Property tests" value="6 invariants" />
            <DataRow label="Golden snapshot" value={`${v.tokenCards.length} token tapes`} />
            <DataRow label="Jupiter" value={`${v.quotes.length} live quotes`} />
          </div>
          <Link href="/methodology" className="btn mt-3 w-full justify-between">
            Read the methodology <ArrowUpRight className="size-3" />
          </Link>
        </Panel>
      </div>
    </div>
  );
}
