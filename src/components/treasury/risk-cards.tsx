import Link from "next/link";
import { ArrowUpRight, TriangleAlert } from "lucide-react";
import { DataRow, Flag, MiniBar, Panel } from "@/components/ui";
import { fmtNum, fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { RiskReport, TokenCategory } from "@/lib/types";

const CATEGORY_COLOR: Record<TokenCategory, string> = {
  stable: "bg-green",
  sol: "bg-cyan",
  major: "bg-amber",
  longtail: "bg-orange",
};

export function ConcentrationCard({ report }: { report: RiskReport }) {
  const c = report.concentration;
  const total = report.tokens.reduce((s, t) => s + t.weightPct, 0) || 100;
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <p className="label">Concentration</p>
        <span className="font-mono text-[9px] text-faint">HHI {c.hhi.toFixed(3)}</span>
      </div>

      <div className="mt-3 flex h-2 w-full overflow-hidden rounded-full bg-line">
        {report.tokens.map((t) => (
          <div
            key={t.mint}
            className={CATEGORY_COLOR[t.category]}
            style={{ width: `${(t.weightPct / total) * 100}%` }}
            title={`${t.symbol} ${t.weightPct.toFixed(1)}%`}
          />
        ))}
      </div>
      <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1">
        {report.tokens.slice(0, 6).map((t) => (
          <span key={t.mint} className="flex items-center gap-1 font-mono text-[9px] text-faint">
            <span className={`size-1.5 rounded-sm ${CATEGORY_COLOR[t.category]}`} />
            {t.symbol} {t.weightPct.toFixed(0)}%
          </span>
        ))}
      </div>

      <div className="mt-4">
        <DataRow label="Top holding" value={`${c.topTokenSymbol} ${c.topTokenPct.toFixed(1)}%`} />
        <DataRow label="Effective N" value={c.effectiveN.toFixed(2)} hint="1 / HHI" />
        <DataRow
          label={`Largest long-tail (${c.topLongtailSymbol})`}
          value={`${c.topLongtailPct.toFixed(1)}%`}
          hint={`${c.topPoolSharePct.toFixed(1)}% of its top pool`}
          tone={c.topLongtailPct > 50 && c.topPoolSharePct > 25 ? "red" : "ink"}
        />
        <DataRow
          label={`Top-40 holders · ${c.top40TokenSymbol}`}
          value={c.top40Known ? fmtPctRaw(c.top40HolderPct, 1) : "n/a"}
          tone={c.top40Known && c.top40HolderPct > 60 ? "amber" : "ink"}
        />
      </div>
    </Panel>
  );
}

export function VarCard({ report }: { report: RiskReport }) {
  const v = report.var;
  const threshold = report.markedUsd * 0.05;
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <p className="label">Historical risk</p>
        <span className={`pill ${v.available ? "" : "pill-amber"}`}>
          {v.available ? `${v.observations}d window` : "insufficient history"}
        </span>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3">
        <div>
          <p className="label">VaR95 · 1d</p>
          <p className="mt-1.5 font-display text-2xl leading-none tracking-[-0.04em] text-red num">
            {v.available ? fmtPctRaw(v.var95Pct * 100, 1) : "n/a"}
          </p>
          <p className="mt-1 font-mono text-[9px] text-faint">
            {v.available ? fmtUsd(v.var95Usd) : "need ≥10 closes"}
          </p>
        </div>
        <div>
          <p className="label">CVaR95 · 1d</p>
          <p className="mt-1.5 font-display text-2xl leading-none tracking-[-0.04em] text-amber num">
            {v.available ? fmtPctRaw(v.cvar95Pct * 100, 1) : "n/a"}
          </p>
          <p className="mt-1 font-mono text-[9px] text-faint">
            {v.available ? fmtUsd(v.cvar95Usd) : "not estimated"}
          </p>
        </div>
      </div>
      <div className="mt-3">
        <MiniBar value={v.var95Usd} max={Math.max(threshold, v.var95Usd)} tone={v.var95Pct > 0.05 ? "red" : "amber"} height={4} />
        <div className="mt-1 flex justify-between font-mono text-[8px] text-faint">
          <span>0</span>
          <span>5% policy line · {fmtUsd(threshold)}</span>
        </div>
      </div>
      <div className="mt-4 border-t border-line pt-3">
        <p className="label mb-2">Contribution</p>
        {!v.available ? (
          <p className="text-[10px] leading-relaxed text-faint">
            Align at least 10 daily closes to estimate VaR and its contributors.
          </p>
        ) : null}
        {v.contributions
          .slice()
          .sort((a, b) => Math.abs(b.componentUsd) - Math.abs(a.componentUsd))
          .slice(0, 4)
          .map((c) => (
            <div key={c.mint} className="flex items-center justify-between gap-2 border-b border-line/50 py-1.5 last:border-0">
              <span className="font-mono text-[10px] text-muted">{c.symbol}</span>
              <span className="font-mono text-[9px] text-faint">β {fmtNum(c.beta, 2)}</span>
              <span className={`ml-auto font-mono text-[10px] num ${c.componentUsd > 0 ? "text-red" : "text-green"}`}>
                {fmtUsd(Math.abs(c.componentUsd))}
              </span>
            </div>
          ))}
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-faint">
        {v.available
          ? `Worst 7d: ${fmtPctRaw(v.worst7dPct * 100, 1)} · annualised vol ${fmtPctRaw(v.volAnnualPct * 100, 0)}. VaR is historical, not a forecast.`
          : "VaR is unavailable rather than assumed to be zero. Add more price history or treat the risk rule as unchecked."}
      </p>
    </Panel>
  );
}

export function RunwayCard({ report }: { report: RiskReport }) {
  const r = report.runway;
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <p className="label">Burn runway</p>
        <Link href={`/t/${report.treasuryId}/stress`} className="flex items-center gap-1 font-mono text-[9px] text-orange">
          stress <ArrowUpRight className="size-3" />
        </Link>
      </div>
      <p className="mt-3 font-display text-3xl leading-none tracking-[-0.05em] num">
        {r.monthsP50.toFixed(1)}
        <span className="ml-1 text-[11px] font-normal tracking-normal text-faint">months p50</span>
      </p>
      <div className="mt-3 grid grid-cols-3 gap-2">
        {[
          ["p10", r.monthsP10],
          ["p50", r.monthsP50],
          ["p90", r.monthsP90],
        ].map(([label, value]) => (
          <div key={label as string} className="rounded border border-line bg-panel2 px-2 py-1.5">
            <p className="font-mono text-[8px] uppercase tracking-[0.1em] text-faint">{label}</p>
            <p className="mt-0.5 font-mono text-[12px] num">{(value as number).toFixed(1)}mo</p>
          </div>
        ))}
      </div>
      <div className="mt-4">
        <DataRow label="Monthly burn" value={fmtUsd(r.burnUsd)} />
        <DataRow label="Stable bucket" value={fmtUsd(r.stableUsd)} />
        <DataRow label="Deterministic" value={`${r.monthsDeterministic.toFixed(1)} mo`} hint="no price path, only exit costs" />
      </div>
      <p className="mt-3 text-[9px] leading-relaxed text-faint">{r.note}</p>
    </Panel>
  );
}

export function AssumptionsCard({ report }: { report: RiskReport }) {
  const a = report.assumptions;
  return (
    <Panel className="p-4">
      <div className="flex items-center justify-between">
        <p className="label">Assumptions</p>
        <span className="font-mono text-[9px] text-faint">editable</span>
      </div>
      <div className="mt-3">
        <DataRow label="Participation cap" value={`${a.participationPct}%`} hint="of hourly volume (top-pool median)" tone="orange" />
        <DataRow label="Priority cost" value={`${a.priorityBps} bps`} />
        <DataRow label="Fixed cost" value={fmtUsdExact(a.fixedTxCostUsd)} hint="per token" />
        <DataRow label="VaR confidence" value={fmtPctRaw(a.varConfidence * 100, 0)} />
        <DataRow label="Bootstrap" value={`${a.bootstrapPaths.toLocaleString()} paths`} hint={`${a.bootstrapBlockDays}-day blocks`} />
        <DataRow
          label="Jupiter check"
          value={report.validationErrorBps === null ? "n/a" : `${report.validationErrorBps.toFixed(0)} bps`}
          tone={report.validationErrorBps !== null && report.validationErrorBps > 100 ? "amber" : "green"}
        />
      </div>
      <p className="mt-3 text-[10px] leading-relaxed text-faint">
        Open the assumptions drawer in the tab bar to change participation, burn, or bootstrap
        depth. The URL is shareable.
      </p>
    </Panel>
  );
}

export function DataQualityCard({ report }: { report: RiskReport }) {
  const flags = report.tokens.flatMap((t) =>
    t.flags.map((f) => ({ symbol: t.symbol, flag: f })),
  );
  const unique = [...new Set(report.warnings)];
  return (
    <Panel className="p-4 sm:p-5">
      <div className="grid gap-6 lg:grid-cols-[0.9fr_1.1fr]">
        <div>
          <div className="flex items-center justify-between gap-3">
            <div>
              <p className="label">Data quality</p>
              <p className="mt-1 text-[12px] text-muted">
                What the model could not resolve, stated instead of hidden.
              </p>
            </div>
            <Link href={`/t/${report.treasuryId}/validation`} className="flex items-center gap-1 font-mono text-[9px] text-accent hover:underline">
              validation <ArrowUpRight className="size-3" />
            </Link>
          </div>
          {unique.length === 0 && flags.length === 0 ? (
            <div className="mt-4 flex items-center gap-2 rounded border border-green/30 bg-green/5 px-3 py-2">
              <span className="size-1.5 rounded-full bg-green" />
              <p className="text-[11px] text-green">No unresolved data-quality flags.</p>
            </div>
          ) : (
            <div className="mt-3 space-y-2">
              {unique.slice(0, 6).map((w) => (
                <div key={w} className="flex gap-2 text-[11px] leading-relaxed text-muted">
                  <TriangleAlert className="mt-0.5 size-3 shrink-0 text-amber" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          )}
        </div>
        <div className="border-t border-line pt-4 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
          <p className="label">Token flags</p>
          <div className="mt-3 flex flex-wrap gap-1.5">
            {flags.slice(0, 14).map((f) => (
              <Flag key={`${f.symbol}-${f.flag}`} tone={f.flag.includes("fallback") ? "amber" : "neutral"}>
                {f.symbol} · {f.flag}
              </Flag>
            ))}
            {flags.length > 14 ? <Flag>+{flags.length - 14} more</Flag> : null}
            {flags.length === 0 ? <Flag tone="green">No token-level flags</Flag> : null}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-faint">
            Reserve fallback means the tape was too thin for a calibrated depth. A pool-share flag
            means the position is large relative to that pool. Neither is hidden from the verdict.
          </p>
        </div>
      </div>
    </Panel>
  );
}

export function CostCard({ report }: { report: RiskReport }) {
  const e = report.realizable["1"];
  const total = Math.max(1, e.impactUsd + e.feeUsd + e.priorityUsd + e.fixedUsd);
  const rows = [
    { key: "impact", label: "Price impact", value: e.impactUsd, color: "bg-amber" },
    { key: "fee", label: "Pool fees", value: e.feeUsd, color: "bg-orange" },
    { key: "priority", label: "Priority", value: e.priorityUsd, color: "bg-red" },
    { key: "fixed", label: "Fixed", value: e.fixedUsd, color: "bg-muted" },
  ];
  return (
    <Panel className="p-4">
      <p className="label">1-day exit cost decomposition</p>
      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-line">
        {rows.map((r) => (
          <div key={r.key} className={r.color} style={{ width: `${(r.value / total) * 100}%` }} title={`${r.label} ${fmtUsdExact(r.value)}`} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-x-4">
        {rows.map((r) => (
          <div key={r.key} className="flex items-center justify-between border-b border-line/50 py-1.5">
            <span className="flex items-center gap-1.5 text-[10px] text-muted">
              <span className={`size-1.5 rounded-sm ${r.color}`} /> {r.label}
            </span>
            <span className="font-mono text-[10px] num">{fmtUsdExact(r.value)}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 font-mono text-[9px] leading-relaxed text-faint">
        {fmtPctRaw(e.haircutPct * 100, 2)} all-in on {fmtUsdExact(e.capacityUsd)} exited.
        The larger cost is the value that cannot exit at all.
      </p>
    </Panel>
  );
}
