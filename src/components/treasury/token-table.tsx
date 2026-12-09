import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Flag, Sparkline } from "@/components/ui";
import { fmtAmount, fmtPctRaw, fmtUsd } from "@/lib/format";
import type { RiskReport } from "@/lib/types";

function badge(symbol: string, category: string) {
  const tone =
    category === "stable"
      ? "border-green/30 bg-green/10 text-green"
      : category === "sol"
        ? "border-cyan/30 bg-cyan/10 text-cyan"
        : category === "major"
          ? "border-amber/30 bg-amber/10 text-amber"
          : "border-orange/30 bg-orange/10 text-orange";
  return (
    <span className={`flex size-7 shrink-0 items-center justify-center rounded border font-mono text-[9px] ${tone}`}>
      {symbol.slice(0, 3)}
    </span>
  );
}

export function TokenTable({ report }: { report: RiskReport }) {
  return (
    <div className="overflow-x-auto">
      <table className="table">
        <thead>
          <tr>
            <th>Asset</th>
            <th className="text-right">Marked</th>
            <th className="text-right">Weight</th>
            <th className="text-right">1d exit</th>
            <th className="text-right">7d exit</th>
            <th className="text-right">Own pool share</th>
            <th className="text-right">Exit half</th>
            <th>Flags</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {report.tokens.map((t) => {
            const one = t.exits["1"];
            const seven = t.exits["7"];
            const closes = t.sparkline;
            return (
              <tr key={t.mint}>
                <td>
                  <div className="flex items-center gap-2.5">
                    {badge(t.symbol, t.category)}
                    <div className="min-w-0">
                      <p className="font-mono text-[12px] text-ink">{t.symbol}</p>
                      <p className="max-w-[140px] truncate text-[10px] text-faint">{t.name}</p>
                    </div>
                    {closes.length > 2 ? (
                      <Sparkline values={closes} width={54} height={20} tone={t.category === "stable" ? "green" : "muted"} />
                    ) : null}
                  </div>
                </td>
                <td className="text-right">
                  <p className="font-mono text-[11px] num text-ink">{fmtUsd(t.valueUsd)}</p>
                  <p className="font-mono text-[9px] text-faint">{fmtAmount(t.amount)}</p>
                </td>
                <td className="text-right font-mono text-[11px] num text-muted">{t.weightPct.toFixed(1)}%</td>
                <td className="text-right">
                  <p className="font-mono text-[11px] num text-orange">{fmtUsd(one.realizableUsd)}</p>
                  <p className="font-mono text-[9px] text-faint">{one.fullyExitable ? "full" : `${fmtPctRaw(one.capacityUsd / Math.max(1, t.valueUsd) * 100, 0)} cap`}</p>
                </td>
                <td className="text-right">
                  <p className="font-mono text-[11px] num">{fmtUsd(seven.realizableUsd)}</p>
                  <p className="font-mono text-[9px] text-faint">{seven.fullyExitable ? "full" : "partial"}</p>
                </td>
                <td className="text-right">
                  <span
                    className={`font-mono text-[11px] num ${
                      t.ownPoolSharePct > 100 ? "text-red" : t.ownPoolSharePct > 25 ? "text-amber" : "text-muted"
                    }`}
                  >
                    {t.ownPoolSharePct.toFixed(1)}%
                  </span>
                  <p className="max-w-[100px] truncate text-right font-mono text-[9px] text-faint">{t.topPoolName}</p>
                </td>
                <td className="text-right font-mono text-[11px] num text-muted">
                  {t.category === "stable" ? "now" : t.daysToExitHalf > 9000 ? ">30y" : `${t.daysToExitHalf.toFixed(1)}d`}
                </td>
                <td>
                  <div className="flex max-w-[170px] flex-wrap gap-1">
                    {t.flags.slice(0, 2).map((f) => (
                      <Flag key={f} tone={f.includes("fallback") ? "amber" : f.includes("pool") ? "red" : "neutral"}>
                        {f}
                      </Flag>
                    ))}
                    {t.flags.length > 2 ? <Flag>+{t.flags.length - 2}</Flag> : null}
                    {t.flags.length === 0 ? <Flag tone="green">clean</Flag> : null}
                  </div>
                </td>
                <td className="text-right">
                  <Link
                    href={`/t/${report.treasuryId}/liquidity?token=${t.mint}`}
                    className="inline-flex text-faint hover:text-orange"
                    aria-label={`Open ${t.symbol} liquidity`}
                  >
                    <ArrowUpRight className="size-3.5" />
                  </Link>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
