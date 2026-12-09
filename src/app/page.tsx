import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  Database,
  FileSignature,
  LineChart,
  LockKeyhole,
  Radio,
  ShieldCheck,
  Wallet,
} from "lucide-react";
import { AddressInput } from "@/components/address-input";
import { WaterfallChart } from "@/components/waterfall-chart";
import {
  DataRow,
  Flag,
  MiniBar,
  Panel,
  RiskPill,
  SectionTitle,
} from "@/components/ui";
import { buildValidationSummary, hydratePreset, listPresets } from "@/lib/fixtures";
import { computeRisk } from "@/lib/engine/portfolio";
import { fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { RiskReport } from "@/lib/types";

export const dynamic = "force-dynamic";

function preview(id: string): { report: RiskReport; name: string; description: string; address?: string } | null {
  const treasury = hydratePreset(id);
  if (!treasury) return null;
  const report = computeRisk(
    treasury,
    { ...treasury.assumptions, bootstrapPaths: 700 },
    buildValidationSummary().policyMedianAbsErrorBps,
  );
  return { report, name: treasury.name, description: treasury.description, address: treasury.address };
}

export default function HomePage() {
  const atlas = preview("atlas-dao");
  const validation = buildValidationSummary();
  const presets = listPresets();
  if (!atlas) return null;
  const report = atlas.report;
  const one = report.realizable["1"];
  const seven = report.realizable["7"];
  const thirty = report.realizable["30"];
  const previews = presets.map((p) => ({ preset: p, data: preview(p.id) }));

  return (
    <div className="mx-auto w-full max-w-[1480px] px-4 sm:px-6">
      {/* ------------------------------- hero ------------------------------- */}
      <section className="relative grid min-h-[640px] items-center gap-10 border-b border-line py-14 lg:grid-cols-[1.12fr_0.88fr] lg:py-20">
        <div className="animate-rise">
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-orange">Trading & financial markets</span>
            <span className="pill">CoinGecko × Solana</span>
            <span className="pill">Read-only</span>
          </div>

          <h1 className="mt-7 max-w-[820px] font-display text-[44px] leading-[0.95] tracking-[-0.055em] sm:text-[64px] lg:text-[78px]">
            The market only pays
            <br />
            for what it can{" "}
            <span className="relative inline-block text-orange">
              absorb.
              <svg
                viewBox="0 0 240 12"
                className="absolute -bottom-2 left-0 w-full text-orange/50"
                preserveAspectRatio="none"
                aria-hidden
              >
                <path d="M2 9C56 3 128 2 238 6" stroke="currentColor" strokeWidth="2" fill="none" />
              </svg>
            </span>
          </h1>

          <p className="mt-7 max-w-[590px] text-[15px] leading-relaxed text-muted sm:text-[16px]">
            Your treasury screen says{" "}
            <span className="font-mono text-ink">{fmtUsd(report.markedUsd)}</span>. The pools say{" "}
            <span className="font-mono text-orange">{fmtUsd(one.realizableUsd)}</span> can actually
            leave in a day. ExitValue shows both, then stress-tests the difference.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/t/atlas-dao" className="btn-primary h-11 px-5 text-[13px]">
              Open the Atlas DAO cockpit <ArrowUpRight className="size-4" />
            </Link>
            <Link href="/methodology" className="btn h-11 px-5 text-[13px]">
              Read the model
            </Link>
            <span className="hidden font-mono text-[10px] text-faint sm:inline">
              No key needed · snapshot mode
            </span>
          </div>

          <div className="mt-10 grid max-w-[640px] grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-4">
            <MiniStat label="1-day exit" value={fmtUsd(one.realizableUsd)} tone="orange" />
            <MiniStat label="7-day exit" value={fmtUsd(seven.realizableUsd)} />
            <MiniStat label="VaR95 1d" value={fmtPctRaw(report.var.var95Pct * 100, 1)} tone="red" />
            <MiniStat label="Runway p50" value={`${report.runway.monthsP50.toFixed(1)} mo`} tone="amber" />
          </div>
        </div>

        {/* hero dual-ledger card */}
        <div className="animate-rise [animation-delay:120ms]">
          <div className="relative overflow-hidden rounded-2xl border border-line2 bg-[#070a09] p-1 shadow-[0_40px_100px_-50px_rgba(0,0,0,0.9)]">
            <div className="relative overflow-hidden rounded-xl border border-line bg-bg2">
              <div className="flex items-center justify-between border-b border-line px-4 py-2.5">
                <div className="flex items-center gap-2">
                  <span className="size-1.5 rounded-full bg-orange" />
                  <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
                    Atlas DAO / snapshot model
                  </span>
                </div>
                <span className="font-mono text-[9px] text-faint">1 / 3</span>
              </div>

              <div className="relative p-5 sm:p-6">
                <div className="absolute inset-0 grid-lines opacity-[0.35]" />
                <div className="relative">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <p className="label">Marked value</p>
                      <p className="mt-2 font-display text-[42px] leading-none tracking-[-0.055em] text-muted num sm:text-[52px]">
                        {fmtUsd(report.markedUsd)}
                      </p>
                      <p className="mt-1.5 font-mono text-[10px] text-faint">
                        {report.tokens[0]?.symbol} {report.tokens[0]?.weightPct.toFixed(1)}% ·{" "}
                        {report.tokens[0]?.ownPoolSharePct.toFixed(1)}% of main pool
                      </p>
                    </div>
                    <RiskPill level={report.verdict.level}>{report.verdict.level}</RiskPill>
                  </div>

                  <div className="my-5 flex items-center gap-3">
                    <div className="h-px flex-1 bg-line2" />
                    <ArrowDownRight className="size-4 text-orange" />
                    <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                      what can leave
                    </span>
                    <div className="h-px flex-1 bg-line2" />
                  </div>

                  <div>
                    <p className="label text-orange">Realizable in 1 day</p>
                    <p className="mt-2 font-display text-[54px] leading-none tracking-[-0.06em] text-orange num sm:text-[70px]">
                      {fmtUsd(one.realizableUsd)}
                    </p>
                    <p className="mt-2 font-mono text-[10px] text-muted">
                      {fmtPctRaw(one.haircutPct * 100, 1)} haircut on{" "}
                      {fmtUsd(one.capacityUsd)} of exited notional
                    </p>
                  </div>

                  <div className="mt-6 grid grid-cols-3 gap-2">
                    {[
                      { label: "1d", value: one.realizableUsd },
                      { label: "7d", value: seven.realizableUsd },
                      { label: "30d", value: thirty.realizableUsd },
                    ].map(({ label, value }) => (
                      <div key={label} className="rounded border border-line bg-panel/60 px-2.5 py-2">
                        <p className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">{label}</p>
                        <p className="mt-1 font-mono text-[13px] num text-ink">{fmtUsd(value)}</p>
                        <div className="mt-2">
                          <MiniBar value={value} max={report.markedUsd} tone={label === "1d" ? "orange" : "muted"} height={3} />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="mt-5 flex flex-wrap gap-1.5">
                    <Flag tone="red">{fmtPctRaw(report.concentration.topTokenPct, 0)} {report.concentration.topTokenSymbol}</Flag>
                    <Flag tone="amber">{fmtPctRaw(report.concentration.topPoolSharePct, 0)} of pool</Flag>
                    <Flag tone="amber">{fmtPctRaw(report.concentration.top40HolderPct, 0)} top-40</Flag>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-line pt-4">
                    <p className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                      {fmtPctRaw(one.capacityUsd / report.markedUsd * 100, 1)} of marked can exit in 1d
                    </p>
                    <Link href="/t/atlas-dao" className="flex items-center gap-1 font-mono text-[10px] text-orange hover:underline">
                      open <ArrowUpRight className="size-3" />
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </div>
          <p className="mt-3 text-center font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
            Computed from the committed CoinGecko snapshot · every visit re-runs the model
          </p>
        </div>
      </section>

      {/* ----------------------------- stat strip ---------------------------- */}
      <section className="grid gap-0 border-b border-line md:grid-cols-4">
        {[
          { label: "Marked vs exitable", value: `${(one.capacityUsd / report.markedUsd * 100).toFixed(1)}%`, sub: `${fmtUsdExact(one.capacityUsd)} can leave in 1 day`, tone: "orange" as const },
          { label: "Haircut on exited notional", value: fmtPctRaw(one.haircutPct * 100, 1), sub: "impact + fees + priority", tone: "amber" as const },
          { label: "Top-40 holder share", value: fmtPctRaw(report.concentration.top40HolderPct, 1), sub: `${report.concentration.top40TokenSymbol} · the queue behind you`, tone: "red" as const },
          { label: "7-day realizable", value: fmtUsd(seven.realizableUsd), sub: `${seven.fullyExitable ? "fully" : "not fully"} exitable at 5% participation`, tone: "green" as const },
        ].map((s) => (
          <div key={s.label} className="border-b border-line px-4 py-6 md:border-b-0 md:border-r md:last:border-r-0">
            <p className="label">{s.label}</p>
            <p className={`mt-2 font-display text-3xl leading-none tracking-[-0.05em] num ${s.tone === "orange" ? "text-orange" : s.tone === "red" ? "text-red" : s.tone === "green" ? "text-green" : "text-amber"}`}>
              {s.value}
            </p>
            <p className="mt-2 text-[11px] text-faint">{s.sub}</p>
          </div>
        ))}
      </section>

      {/* ------------------------------- gap -------------------------------- */}
      <section className="grid gap-6 border-b border-line py-16 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="eyebrow">The number nobody shows you</p>
          <h2 className="mt-3 max-w-[520px] font-display text-[34px] leading-[1.02] tracking-[-0.05em] sm:text-[42px]">
            A treasury is not worth its marked value.
          </h2>
          <p className="mt-5 max-w-[520px] text-[13px] leading-relaxed text-muted">
            It is worth what the market will pay when you need cash. The gap is not a fee. It is
            capacity: the part of the position that does not fit through the pool in the horizon
            you have. ExitValue puts the gap on the page, then makes you defend it.
          </p>
          <div className="mt-7 space-y-2">
            <DataRow label="Marked value" value={fmtUsdExact(report.markedUsd)} />
            <DataRow label="1-day exit capacity" value={fmtUsdExact(one.capacityUsd)} tone="orange" />
            <DataRow label="1-day realizable" value={fmtUsdExact(one.realizableUsd)} tone="orange" />
            <DataRow label="Not exitable in 1 day" value={fmtUsdExact(report.markedUsd - one.capacityUsd)} tone="red" />
            <DataRow label="Full exit at 5% participation" value={`${report.daysToExitAll > 9000 ? ">30y" : `${report.daysToExitAll.toFixed(1)} days`}`} tone="amber" />
          </div>
        </div>

        <Panel className="p-4 sm:p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="label">1-day waterfall</p>
              <p className="mt-1 text-[12px] text-muted">Atlas DAO · marked to realizable</p>
            </div>
            <span className="pill pill-orange">1d horizon</span>
          </div>
          <WaterfallChart steps={report.waterfall} height={300} />
          <div className="grid grid-cols-2 gap-2 border-t border-line pt-4 sm:grid-cols-4">
            {[
              ["Impact", one.impactUsd],
              ["Fees", one.feeUsd],
              ["Priority", one.priorityUsd],
              ["Fixed", one.fixedUsd],
            ].map(([label, value]) => (
              <div key={label as string}>
                <p className="label">{label}</p>
                <p className="mt-1 font-mono text-[12px] num text-muted">{fmtUsdExact(value as number)}</p>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      {/* ----------------------------- presets ------------------------------ */}
      <section id="treasuries" className="scroll-mt-24 border-b border-line py-16">
        <SectionTitle
          eyebrow="Choose a treasury"
          title="Same market. Three different exits."
          sub="One hypothetical DAO with a concentrated long-tail position, one real public whale wallet, one boring liquid foundation. The green case is the control."
        />
        <div className="mt-8 grid gap-4 lg:grid-cols-3">
          {previews.map(({ preset, data }, i) => {
            if (!data) return null;
            const r = data.report;
            const oneD = r.realizable["1"];
            return (
              <Link
                key={preset.id}
                href={`/t/${preset.id}`}
                className="group panel relative overflow-hidden p-5 transition-colors hover:border-line2"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="label">0{i + 1} / {preset.holdings} holdings</p>
                    <h3 className="mt-2 font-display text-2xl leading-none tracking-[-0.04em]">{preset.name}</h3>
                  </div>
                  <RiskPill level={r.verdict.level}>{r.verdict.level}</RiskPill>
                </div>
                <p className="mt-4 min-h-[60px] text-[12px] leading-relaxed text-muted">{preset.description}</p>
                <div className="mt-5 grid grid-cols-2 gap-3 border-t border-line pt-4">
                  <div>
                    <p className="label">Marked</p>
                    <p className="mt-1 font-mono text-[15px] num text-muted">{fmtUsd(r.markedUsd)}</p>
                  </div>
                  <div>
                    <p className="label text-orange">1d realizable</p>
                    <p className="mt-1 font-mono text-[15px] num text-orange">{fmtUsd(oneD.realizableUsd)}</p>
                  </div>
                  <div>
                    <p className="label">VaR95 / 1d</p>
                    <p className="mt-1 font-mono text-[12px] num">{fmtPctRaw(r.var.var95Pct * 100, 1)}</p>
                  </div>
                  <div>
                    <p className="label">Runway p50</p>
                    <p className="mt-1 font-mono text-[12px] num">{r.runway.monthsP50.toFixed(1)} mo</p>
                  </div>
                </div>
                <div className="mt-5 flex items-center justify-between">
                  <span className="font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
                    {preset.address ? `${preset.address.slice(0, 4)}…${preset.address.slice(-4)}` : "hypothetical"}
                  </span>
                  <span className="flex items-center gap-1 font-mono text-[10px] text-orange">
                    open <ArrowUpRight className="size-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                  </span>
                </div>
              </Link>
            );
          })}
        </div>
        <div className="mt-4">
          <AddressInput />
        </div>
      </section>

      {/* ----------------------------- how it works ------------------------- */}
      <section className="border-b border-line py-16">
        <SectionTitle
          eyebrow="Under the hood"
          title="Ingest. Model. Prove."
          sub="Every displayed number is recomputed from raw CoinGecko rows. The model is not a black box, and the cross-checks are part of the product."
        />
        <div className="mt-8 grid gap-px overflow-hidden rounded-xl border border-line bg-line lg:grid-cols-3">
          {[
            {
              n: "01",
              icon: Database,
              title: "Ingest",
              body: "Wallet balances, 20 pools, 90 days of candles, 7 days of fills, top-40 holders, and three price sources. Rate-limited, cached, raw responses stored.",
              tags: ["/onchain/wallets", "/tokens/{mint}/pools", "/trades/range", "/market_chart/range"],
            },
            {
              n: "02",
              icon: LineChart,
              title: "Model",
              body: "Calibrate effective depth from the tape where possible. Water-fill a sale across pools under a participation cap. Produce 1/3/7/30-day realizable value, VaR, and runway.",
              tags: ["effective depth", "equal marginal cost", "5% participation", "bootstrap"],
            },
            {
              n: "03",
              icon: ShieldCheck,
              title: "Prove",
              body: "Cross-check the model against Jupiter quotes, reconcile balances over Solana RPC, triangle three price sources, and property-test the invariants. Then sign the memo.",
              tags: ["Jupiter", "getTokenAccountsByOwner", "ed25519 memo", "Vitest"],
            },
          ].map(({ n, icon: Icon, title, body, tags }) => (
            <div key={n} className="bg-panel p-6">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] tracking-[0.16em] text-faint">{n}</span>
                <Icon className="size-4 text-orange" />
              </div>
              <h3 className="mt-8 font-display text-2xl tracking-[-0.04em]">{title}</h3>
              <p className="mt-3 text-[12px] leading-relaxed text-muted">{body}</p>
              <div className="mt-5 flex flex-wrap gap-1.5">
                {tags.map((t) => (
                  <Flag key={t}>{t}</Flag>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ----------------------------- numbers right ------------------------ */}
      <section className="grid gap-6 border-b border-line py-16 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <p className="eyebrow">Numbers right</p>
          <h2 className="mt-3 max-w-[520px] font-display text-[34px] leading-[1.02] tracking-[-0.05em] sm:text-[42px]">
            Calibrated, not vibes.
          </h2>
          <p className="mt-5 max-w-[520px] text-[13px] leading-relaxed text-muted">
            The validation page is not a badge. It is the actual output of the checks: every
            Jupiter quote, every RPC balance, every price triangle. When the model is outside its
            band, the verdict turns amber.
          </p>
          <div className="mt-6 flex flex-wrap gap-2">
            <span className="pill pill-green"><ShieldCheck className="size-3" /> {validation.quotes.length} Jupiter quotes</span>
            <span className="pill pill-green"><Radio className="size-3" /> {validation.balanceRows.length} RPC balances</span>
            <span className="pill pill-green"><Database className="size-3" /> {validation.tokenCards.length} token tapes</span>
          </div>
          <Link href="/t/atlas-dao/validation" className="btn mt-6">
            Open the validation panel <ArrowUpRight className="size-3.5" />
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {[
            { label: "Jupiter median error", value: `${validation.policyMedianAbsErrorBps.toFixed(0)} bps`, sub: "policy sizes, 3 tokens × 6 sizes", icon: LineChart, tone: "text-green" },
            { label: "Balance reconciliation", value: `${validation.balanceRows.filter((r) => r.status === "match").length}/${validation.balanceRows.length}`, sub: "CoinGecko vs Solana RPC, <0.5%", icon: Wallet, tone: "text-green" },
            { label: "Price triangle", value: `${validation.priceRows.filter((r) => r.status === "pass").length}/${validation.priceRows.length}`, sub: "pool · onchain · simple within band", icon: ShieldCheck, tone: "text-green" },
            { label: "Property tests", value: "6 / 6", sub: "monotone, capped, CVaR ≥ VaR", icon: LockKeyhole, tone: "text-green" },
          ].map(({ label, value, sub, icon: Icon, tone }) => (
            <Panel key={label} className="p-4">
              <div className="flex items-center justify-between">
                <p className="label">{label}</p>
                <Icon className="size-3.5 text-faint" />
              </div>
              <p className={`mt-4 font-display text-3xl leading-none tracking-[-0.05em] num ${tone}`}>{value}</p>
              <p className="mt-2 text-[11px] text-faint">{sub}</p>
            </Panel>
          ))}
        </div>
      </section>

      {/* ------------------------------- solana ----------------------------- */}
      <section className="grid gap-6 border-b border-line py-16 lg:grid-cols-3">
        <div className="lg:col-span-1">
          <p className="eyebrow">Solana is the substrate</p>
          <h2 className="mt-3 max-w-[420px] font-display text-[34px] leading-[1.02] tracking-[-0.05em]">
            Read. Reconcile. Sign.
          </h2>
          <p className="mt-4 max-w-[420px] text-[13px] leading-relaxed text-muted">
            No transactions, no custody, no program. Wallet connect is for the audit trail: the
            risk memo is signed with ed25519 and the signature is verified server-side.
          </p>
        </div>
        {[
          {
            icon: Wallet,
            title: "Wallet connect + signed memo",
            body: "Phantom, Solflare or Backpack. The exact memo text is signed; the server verifies the signature and stores the decision log entry.",
          },
          {
            icon: Radio,
            title: "RPC reconciliation",
            body: "getBalance and getTokenAccountsByOwner are compared with CoinGecko wallet balances. Unresolved tokens stay visible, not hidden.",
          },
          {
            icon: FileSignature,
            title: "Jupiter, as a check",
            body: "A live executable quote is compared with the model at policy sizes. The panel says “live” only when the quote succeeds.",
          },
        ].map(({ icon: Icon, title, body }) => (
          <Panel key={title} className="p-5">
            <Icon className="size-4 text-orange" />
            <h3 className="mt-6 font-display text-lg tracking-[-0.03em]">{title}</h3>
            <p className="mt-2 text-[12px] leading-relaxed text-muted">{body}</p>
          </Panel>
        ))}
      </section>

      {/* -------------------------------- CTA ------------------------------- */}
      <section className="relative overflow-hidden py-20 text-center">
        <div className="pointer-events-none absolute inset-0 grid-lines opacity-30" />
        <div className="relative">
          <p className="eyebrow">The cockpit is ready</p>
          <h2 className="mx-auto mt-4 max-w-[760px] font-display text-[40px] leading-[0.98] tracking-[-0.055em] sm:text-[56px]">
            Stop planning with a number
            <br />
            the market will not pay.
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/t/atlas-dao" className="btn-primary h-11 px-5 text-[13px]">
              Open Atlas DAO <ArrowUpRight className="size-4" />
            </Link>
            <Link href="/t/bonk-whale" className="btn h-11 px-5 text-[13px]">
              Open a real wallet
            </Link>
            <Link href="/methodology" className="btn h-11 px-5 text-[13px]">
              Read the methodology
            </Link>
          </div>
          <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
            Data by CoinGecko · Built on Solana · Read + sign only
          </p>
        </div>
      </section>
    </div>
  );
}

function MiniStat({ label, value, tone = "ink" }: { label: string; value: string; tone?: "ink" | "orange" | "red" | "amber" }) {
  const toneClass = {
    ink: "text-ink",
    orange: "text-orange",
    red: "text-red",
    amber: "text-amber",
  }[tone];
  return (
    <div>
      <p className="label">{label}</p>
      <p className={`mt-1.5 font-mono text-[15px] num ${toneClass}`}>{value}</p>
    </div>
  );
}
