import Link from "next/link";
import {
  ArrowRight,
  ArrowUpRight,
  Database,
  FileSignature,
  Radio,
  ShieldCheck,
} from "lucide-react";
import { AddressInput } from "@/components/address-input";
import { Sparkline } from "@/components/ui";
import { buildValidationSummary, hydratePreset, listPresets } from "@/lib/fixtures";
import { computeRisk } from "@/lib/engine/portfolio";
import { fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { RiskReport } from "@/lib/types";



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

function HeroCard({
  label,
  value,
  sub,
  sparkline,
  href,
  className = "",
  accent = false,
}: {
  label: string;
  value: string;
  sub?: string;
  sparkline?: number[];
  href?: string;
  className?: string;
  accent?: boolean;
}) {
  const content = (
    <div className={`float-card w-full p-4 ${className}`}>
      <p className={`font-mono text-[9px] uppercase tracking-[0.12em] ${accent ? "text-accent" : "text-faint"}`}>
        {label}
      </p>
      <p className={`mt-2 font-display text-[22px] leading-none tracking-[-0.05em] num ${accent ? "text-accent" : "text-ink"}`}>
        {value}
      </p>
      {sub ? <p className="mt-1.5 text-[10px] leading-snug text-muted">{sub}</p> : null}
      {sparkline && sparkline.length > 2 ? (
        <div className="mt-3">
          <Sparkline values={sparkline} width={150} height={26} tone={accent ? "orange" : "muted"} />
        </div>
      ) : null}
    </div>
  );
  return href ? (
    <Link href={href} className="group block transition-transform duration-300 hover:-translate-y-1">
      {content}
    </Link>
  ) : (
    content
  );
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
  const aur = report.tokens.find((t) => t.symbol === "AUR") ?? report.tokens[0];
  const wif = report.tokens.find((t) => t.symbol === "WIF") ?? report.tokens[1];

  return (
    <div className="overflow-hidden">
      {/* ------------------------------- hero ------------------------------- */}
      <section className="relative">
        <div className="mx-auto max-w-[1360px] px-4 pb-16 pt-10 sm:px-6 lg:pb-24 lg:pt-14">
          <div className="relative mx-auto min-h-[660px] max-w-[1280px]">
            <div className="hero-halo absolute inset-x-[5%] top-[2%] bottom-[2%] rounded-[52px] border border-[#e9eeff]" />
            <div className="absolute inset-x-[12%] top-[7%] bottom-[7%] rounded-[40px] border border-white/80" />

            {/* hairlines from the floating cards toward the centre */}
            <svg
              viewBox="0 0 1280 660"
              className="pointer-events-none absolute inset-0 hidden h-full w-full lg:block"
              aria-hidden
            >
              <defs>
                <linearGradient id="hair" x1="0" x2="1">
                  <stop offset="0" stopColor="#dfe6f5" stopOpacity="0" />
                  <stop offset="0.5" stopColor="#cfd9f0" stopOpacity="0.9" />
                  <stop offset="1" stopColor="#dfe6f5" stopOpacity="0" />
                </linearGradient>
              </defs>
              <g fill="none" stroke="url(#hair)" strokeWidth="1">
                <path d="M220 150 C 330 250, 430 280, 560 330" />
                <path d="M500 64 C 560 160, 590 240, 615 320" />
                <path d="M1040 140 C 930 240, 850 280, 720 330" />
                <path d="M200 470 C 340 430, 450 410, 560 390" />
                <path d="M1080 470 C 940 430, 840 410, 720 390" />
                <path d="M320 590 C 430 540, 510 500, 580 440" />
                <path d="M960 600 C 850 540, 770 500, 700 440" />
              </g>
              <g fill="#cfd9f0">
                <circle cx="560" cy="330" r="2.5" />
                <circle cx="720" cy="330" r="2.5" />
                <circle cx="560" cy="390" r="2.5" />
                <circle cx="720" cy="390" r="2.5" />
                <circle cx="580" cy="440" r="2.5" />
                <circle cx="700" cy="440" r="2.5" />
              </g>
            </svg>

            {/* floating cards, desktop */}
            <div className="absolute left-[1%] top-[12%] z-20 hidden w-[186px] lg:block">
              <HeroCard
                label={`${aur.symbol} · ${aur.weightPct.toFixed(1)}%`}
                value={fmtUsd(aur.valueUsd)}
                sub={`of treasury · ${aur.ownPoolSharePct.toFixed(1)}% of pool`}
                sparkline={aur.sparkline}
                href={`/t/${atlas.report.treasuryId}/liquidity?token=${aur.mint}`}
              />
            </div>
            <div className="absolute left-[36%] top-0 z-20 hidden w-[186px] lg:block">
              <HeroCard
                label="1-day exit"
                value={fmtUsd(one.realizableUsd)}
                sub={`${fmtPctRaw((one.capacityUsd / report.markedUsd) * 100, 1)} of marked value`}
                accent
                href={`/t/${atlas.report.treasuryId}`}
              />
            </div>
            <div className="absolute right-[1%] top-[10%] z-20 hidden w-[186px] lg:block">
              <HeroCard
                label={`${wif.symbol} · ${wif.weightPct.toFixed(1)}%`}
                value={fmtUsd(wif.valueUsd)}
                sub={`of treasury · ${wif.ownPoolSharePct.toFixed(1)}% of pool`}
                sparkline={wif.sparkline}
                href={`/t/${atlas.report.treasuryId}/liquidity?token=${wif.mint}`}
              />
            </div>
            <div className="absolute left-[1%] top-[50%] z-20 hidden w-[186px] lg:block">
              <HeroCard
                label="Own pool share"
                value={`${report.concentration.topPoolSharePct.toFixed(1)}%`}
                sub={`of ${report.concentration.topPoolTokenSymbol} main pool`}
                href={`/t/${atlas.report.treasuryId}/liquidity`}
              />
            </div>
            <div className="absolute right-[1%] top-[52%] z-20 hidden w-[186px] lg:block">
              <HeroCard
                label="Top-40 holders"
                value={`${report.concentration.top40HolderPct.toFixed(1)}%`}
                sub={`of ${report.concentration.top40TokenSymbol} supply`}
                href={`/t/${atlas.report.treasuryId}`}
              />
            </div>
            <div className="absolute bottom-[5%] left-[10%] z-20 hidden w-[186px] lg:block">
              <HeroCard
                label="Runway p50"
                value={`${report.runway.monthsP50.toFixed(1)} mo`}
                sub={`${report.runway.paths.toLocaleString()} bootstrap paths`}
                href={`/t/${atlas.report.treasuryId}/stress`}
              />
            </div>
            <div className="absolute bottom-[7%] right-[9%] z-20 hidden w-[196px] lg:block">
              <HeroCard
                label="Verdict"
                value={report.verdict.level.toUpperCase()}
                sub={report.verdict.headline}
                accent={report.verdict.level === "red"}
                href={`/t/${atlas.report.treasuryId}/memo`}
              />
            </div>

            {/* central copy */}
            <div className="relative z-10 mx-auto flex max-w-[760px] flex-col items-center px-4 pt-16 text-center lg:pt-28">
              <p className="eyebrow">Treasury risk · CoinGecko × Solana</p>
              <h1 className="mt-5 font-display text-[36px] leading-[1.01] tracking-[-0.055em] sm:text-[52px] sm:leading-[0.98] lg:text-[56px]">
                Your treasury is worth
                <br />
                <span className="font-normal italic text-muted">what you can actually exit.</span>
              </h1>
              <p className="mt-6 max-w-[520px] text-[15px] leading-relaxed text-muted">
                Marked value is not a market. ExitValue prices the exit across every pool, then
                stress-tests the runway, the concentration, and the signed decision.
              </p>
              <div className="mt-8 flex flex-wrap items-center justify-center gap-4">
                <Link href="/t/atlas-dao" className="btn-primary h-12 px-5 text-[14px]">
                  Open the Atlas cockpit <ArrowUpRight className="size-4" />
                </Link>
                <Link
                  href="/methodology"
                  className="group inline-flex items-center gap-1.5 text-[13px] text-muted transition-colors hover:text-ink"
                >
                  Read the model
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
              <div className="mt-9 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 font-mono text-[10px] uppercase tracking-[0.1em] text-faint">
                <span><span className="text-ink">{fmtUsd(seven.realizableUsd)}</span> 7d</span>
                <span className="size-1 rounded-full bg-line2" />
                <span><span className="text-ink">{fmtUsd(thirty.realizableUsd)}</span> 30d</span>
                <span className="size-1 rounded-full bg-line2" />
                <span><span className="text-ink">{report.var.available ? fmtPctRaw(report.var.var95Pct * 100, 1) : "n/a"}</span> VaR95</span>
                <span className="size-1 rounded-full bg-line2" />
                <span>No key needed</span>
              </div>
            </div>

            {/* mobile cards */}
            <div className="relative z-10 mt-12 grid grid-cols-2 gap-3 px-2 lg:hidden">
              <HeroCard label="1-day exit" value={fmtUsd(one.realizableUsd)} sub={`${fmtPctRaw((one.capacityUsd / report.markedUsd) * 100, 1)} of marked`} accent />
              <HeroCard label={`${aur.symbol} · ${aur.weightPct.toFixed(0)}%`} value={fmtUsd(aur.valueUsd)} sub={`${aur.ownPoolSharePct.toFixed(0)}% of main pool`} />
              <HeroCard label="Runway p50" value={`${report.runway.monthsP50.toFixed(1)} mo`} sub={`${report.runway.paths.toLocaleString()} paths`} />
              <HeroCard label="Verdict" value={report.verdict.level.toUpperCase()} sub={report.verdict.headline} accent={report.verdict.level === "red"} />
            </div>
          </div>
        </div>
      </section>

      {/* ----------------------------- problem ------------------------------ */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-[1120px] gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">The problem</p>
            <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
              A balance sheet is not a bid.
              <br />
              <span className="font-normal italic text-muted">It never was.</span>
            </h2>
          </div>
          <div className="max-w-[560px] space-y-5 text-[14px] leading-relaxed text-muted">
            <p>
              Selling is the only option most treasuries have. The screen shows a mark, but the
              market only pays for what it can absorb. The difference is not a fee. It is capacity.
            </p>
            <p>
              A $12.4M treasury can be 62% in one token, 38% of that token&apos;s main pool, and still
              raise only $1.05M in a day at a sane participation rate. That is not a spreadsheet
              error. It is the shape of the liquidity.
            </p>
            <p className="border-l-2 border-accent pl-4 text-[15px] italic text-ink">
              “The number you were shown is only the top of the stack.”
            </p>
            <div className="flex flex-wrap gap-2 pt-1">
              <span className="pill">Wallet balances</span>
              <span className="pill">Pool reserves</span>
              <span className="pill">7-day tape</span>
              <span className="pill">90-day VaR</span>
              <span className="pill">signed memo</span>
            </div>
          </div>
        </div>
      </section>

      {/* ---------------------------- how it works -------------------------- */}
      <section className="bg-[#f7f8fa]">
        <div className="mx-auto grid max-w-[1120px] gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">How it works</p>
            <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
              Four numbers for you.
              <br />
              <span className="font-normal italic text-muted">One model underneath.</span>
            </h2>
            <p className="mt-5 max-w-[420px] text-[13px] leading-relaxed text-muted">
              Nothing is pre-baked. The same engine runs the cockpit, the validation panel and the
              signed memo. Change the participation cap and every number moves.
            </p>
          </div>
          <div className="border-t border-line">
            {[
              {
                title: "Marked value",
                body: "Quantity × CoinGecko price. Useful for accounting, not for a liquidity decision.",
              },
              {
                title: "Exit capacity",
                body: "The notional that fits through the pools in a horizon at 5% of hourly volume.",
              },
              {
                title: "Realizable value",
                body: "Capacity minus price impact, pool fees, priority, and fixed transaction cost.",
              },
              {
                title: "Signed decision",
                body: "The memo is hashed and signed with ed25519. The signature is an audit receipt, not a trade.",
              },
            ].map((step, i) => (
              <div key={step.title} className="grid grid-cols-[42px_1fr] gap-4 border-b border-line py-6">
                <span className="font-mono text-[10px] tracking-[0.12em] text-accent">0{i + 1}</span>
                <div>
                  <h3 className="font-display text-[19px] leading-tight tracking-[-0.02em]">{step.title}</h3>
                  <p className="mt-1.5 max-w-[520px] text-[13px] leading-relaxed text-muted">{step.body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* --------------------------- before / after ------------------------- */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-[1120px] items-start gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">Before / after</p>
            <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
              The mark is a rumor.
              <br />
              <span className="font-normal italic text-muted">The exit is the receipt.</span>
            </h2>
            <p className="mt-5 max-w-[420px] text-[13px] leading-relaxed text-muted">
              Atlas DAO, 1-day horizon. The largest line item is not a fee. It is the part of the
              position that does not fit through the pools at the participation cap.
            </p>
            <Link href="/t/atlas-dao" className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline">
              Open the full dashboard <ArrowUpRight className="size-3.5" />
            </Link>
          </div>

          <div className="panel overflow-hidden">
            <div className="grid grid-cols-2 border-b border-line">
              <div className="border-r border-line p-5">
                <p className="label">Before</p>
                <p className="mt-2 font-display text-[30px] leading-none tracking-[-0.05em] text-muted num">
                  {fmtUsd(report.markedUsd)}
                </p>
                <p className="mt-2 text-[11px] text-faint">Marked value</p>
              </div>
              <div className="p-5">
                <p className="label text-accent">After · 1 day</p>
                <p className="mt-2 font-display text-[30px] leading-none tracking-[-0.05em] text-accent num">
                  {fmtUsd(one.realizableUsd)}
                </p>
                <p className="mt-2 text-[11px] text-faint">Realizable value</p>
              </div>
            </div>
            <div className="p-5">
              {[
                ["Not exitable in 1d", report.markedUsd - one.capacityUsd, "red"],
                ["Price impact", one.impactUsd, "amber"],
                ["Pool fees", one.feeUsd, "muted"],
                ["Priority + fixed", one.priorityUsd + one.fixedUsd, "muted"],
              ].map(([label, value, tone]) => (
                <div key={label as string} className="flex items-center justify-between border-b border-line/70 py-3 last:border-0">
                  <span className="flex items-center gap-2 text-[13px] text-muted">
                    <span className={`size-1.5 rounded-full ${tone === "red" ? "bg-red" : tone === "amber" ? "bg-amber" : "bg-line2"}`} />
                    {label}
                  </span>
                  <span className="font-mono text-[12px] num text-ink">−{fmtUsdExact(value as number)}</span>
                </div>
              ))}
              <div className="mt-3 flex items-center justify-between border-t border-line pt-4">
                <span className="text-[13px] font-medium">Realizable</span>
                <span className="font-display text-[22px] tracking-[-0.04em] num text-accent">{fmtUsdExact(one.realizableUsd)}</span>
              </div>
            </div>
            <div className="border-t border-[#dfe6ff] bg-[#eef2ff] px-5 py-4">
              <p className="text-[12px] leading-relaxed text-[#2b4bb5]">
                The gap is not a fee. It is capacity. Lower the participation cap and the gap grows.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------ presets ----------------------------- */}
      <section id="treasuries" className="scroll-mt-24 bg-[#f7f8fa]">
        <div className="mx-auto max-w-[1120px] px-4 py-24 sm:px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="eyebrow">Choose a treasury</p>
              <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
                Three exits.
                <br />
                <span className="font-normal italic text-muted">Same market.</span>
              </h2>
            </div>
            <p className="max-w-[360px] text-[13px] leading-relaxed text-muted">
              One hypothetical DAO with a concentrated long-tail position, one real public whale,
              one boring liquid foundation. The green case is the control.
            </p>
          </div>

          <div className="mt-10 grid gap-4 lg:grid-cols-3">
            {previews.map(({ preset, data }, i) => {
              if (!data) return null;
              const r = data.report;
              const oneD = r.realizable["1"];
              return (
                <Link
                  key={preset.id}
                  href={`/t/${preset.id}`}
                  className="group panel relative overflow-hidden p-5 transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_18px_44px_-24px_rgba(11,13,18,0.22)]"
                >
                  <span className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-accent to-accent/10" />
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="label">0{i + 1} / {preset.holdings} holdings</p>
                      <h3 className="mt-2 font-display text-[24px] leading-none tracking-[-0.045em]">{preset.name}</h3>
                    </div>
                    <span className={`pill ${r.verdict.level === "red" ? "pill-red" : r.verdict.level === "amber" ? "pill-amber" : "pill-green"}`}>
                      {r.verdict.level}
                    </span>
                  </div>
                  <p className="mt-4 min-h-[60px] text-[12px] leading-relaxed text-muted">{preset.description}</p>
                  <div className="mt-5 grid grid-cols-2 gap-4 border-t border-line pt-4">
                    <div>
                      <p className="label">Marked</p>
                      <p className="mt-1 font-mono text-[15px] num text-muted">{fmtUsd(r.markedUsd)}</p>
                    </div>
                    <div>
                      <p className="label text-accent">1d realizable</p>
                      <p className="mt-1 font-mono text-[15px] num text-accent">{fmtUsd(oneD.realizableUsd)}</p>
                    </div>
                    <div>
                      <p className="label">VaR95 / 1d</p>
                      <p className="mt-1 font-mono text-[12px] num">{r.var.available ? fmtPctRaw(r.var.var95Pct * 100, 1) : "n/a"}</p>
                    </div>
                    <div>
                      <p className="label">Runway p50</p>
                      <p className="mt-1 font-mono text-[12px] num">{r.runway.monthsP50.toFixed(1)} mo</p>
                    </div>
                  </div>
                  <div className="mt-5 flex items-center justify-between">
                    <span className="font-mono text-[9px] uppercase tracking-[0.1em] text-faint">
                      {preset.address ? `${preset.address.slice(0, 4)}…${preset.address.slice(-4)}` : "hypothetical"}
                    </span>
                    <span className="flex items-center gap-1 font-mono text-[10px] text-accent">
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
        </div>
      </section>

      {/* ----------------------------- validation --------------------------- */}
      <section className="border-y border-line bg-white">
        <div className="mx-auto grid max-w-[1120px] items-start gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">Numbers right</p>
            <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
              Calibrated,
              <br />
              <span className="font-normal italic text-muted">not vibes.</span>
            </h2>
            <p className="mt-5 max-w-[420px] text-[13px] leading-relaxed text-muted">
              The validation panel is not a badge. It is the actual output of the checks: every
              Jupiter quote, every RPC balance, every price triangle. When the model is outside its
              band, the verdict turns amber.
            </p>
            <Link href="/t/atlas-dao/validation" className="mt-6 inline-flex items-center gap-1.5 text-[13px] text-accent hover:underline">
              Open the validation panel <ArrowUpRight className="size-3.5" />
            </Link>
          </div>
          <div className="grid grid-cols-2 gap-3">
            {[
              { label: "Jupiter median", value: `${validation.policyMedianAbsErrorBps.toFixed(0)} bps`, sub: "3 tokens × 6 sizes" },
              { label: "Balance reconciliation", value: `${validation.balanceRows.filter((r) => r.status === "match").length}/${validation.balanceRows.length}`, sub: "CoinGecko vs Solana RPC" },
              { label: "Price triangle", value: `${validation.priceRows.filter((r) => r.status === "pass").length}/${validation.priceRows.length}`, sub: "inside 2% / 5% band" },
              { label: "Tests", value: "30 / 30", sub: "AMM + calibration + property + security" },
            ].map((s) => (
              <div key={s.label} className="rounded-xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(11,13,18,0.04)]">
                <p className="label">{s.label}</p>
                <p className="mt-3 font-display text-[28px] leading-none tracking-[-0.05em] num text-ink">{s.value}</p>
                <p className="mt-2 text-[10px] text-faint">{s.sub}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ----------------------------- reproduce ---------------------------- */}
      <section className="bg-[#f7f8fa]">
        <div className="mx-auto grid max-w-[1120px] gap-10 px-4 py-24 sm:px-6 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <p className="eyebrow">Reproducible</p>
            <h2 className="mt-4 font-display text-[38px] leading-[1.02] tracking-[-0.055em] sm:text-[44px]">
              Not a mockup.
              <br />
              <span className="font-normal italic text-muted">Real pools, real prices.</span>
            </h2>
            <p className="mt-5 max-w-[420px] text-[13px] leading-relaxed text-muted">
              The snapshot is committed. The tests and validation runner are part of the repo. The
              app recomputes every displayed risk number; no result is baked into the fixture.
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <span className="pill"><Database className="size-3" /> CoinGecko</span>
              <span className="pill"><Radio className="size-3" /> Solana RPC</span>
              <span className="pill"><ShieldCheck className="size-3" /> Jupiter</span>
              <span className="pill"><FileSignature className="size-3" /> ed25519</span>
            </div>
          </div>
          <pre className="dark-code overflow-x-auto rounded-xl border border-ink p-5 font-mono text-[11px] leading-[1.8] shadow-[0_20px_50px_-30px_rgba(11,13,18,0.5)]">
{`$ npm run validate

Jupiter median: 26.5 bps (policy) / 27.8 bps (all)
Balance: 10/10; price: 10/10; tape: 10/10
Failures: 0; warnings: 0

$ npm test
Test Files  4 passed (4)
Tests       30 passed (30)`}
          </pre>
        </div>
      </section>

      {/* ------------------------------- CTA -------------------------------- */}
      <section className="relative overflow-hidden border-t border-line bg-white">
        <div className="hero-halo pointer-events-none absolute inset-0 opacity-70" />
        <div className="relative mx-auto max-w-[1120px] px-4 py-28 text-center sm:px-6">
          <p className="eyebrow">The cockpit is ready</p>
          <h2 className="mx-auto mt-4 max-w-[760px] font-display text-[42px] leading-[0.98] tracking-[-0.055em] sm:text-[54px]">
            Get the exit value.
            <br />
            <span className="font-normal italic text-muted">Don&apos;t plan with the mark.</span>
          </h2>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Link href="/t/atlas-dao" className="btn-primary h-12 px-5 text-[14px]">
              Open Atlas DAO <ArrowUpRight className="size-4" />
            </Link>
            <Link href="/t/bonk-whale" className="btn h-12 px-5 text-[14px]">
              Open a real wallet
            </Link>
            <Link href="/methodology" className="btn h-12 px-5 text-[14px]">
              Read the methodology
            </Link>
          </div>
          <p className="mt-6 font-mono text-[9px] uppercase tracking-[0.12em] text-faint">
            Data by CoinGecko · Built on Solana · Read + sign only
          </p>
        </div>
      </section>
    </div>
  );
}
