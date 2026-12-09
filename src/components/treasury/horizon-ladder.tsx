import { MiniBar } from "@/components/ui";
import { fmtPctRaw, fmtUsd } from "@/lib/format";
import type { RiskReport } from "@/lib/types";

const HORIZONS = [
  { d: 1, label: "1 day", tone: "orange" as const },
  { d: 3, label: "3 days", tone: "amber" as const },
  { d: 7, label: "7 days", tone: "muted" as const },
  { d: 30, label: "30 days", tone: "muted" as const },
];

export function HorizonLadder({ report }: { report: RiskReport }) {
  return (
    <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
      {HORIZONS.map(({ d, label, tone }) => {
        const e = report.realizable[String(d)];
        const pct = e.capacityUsd / Math.max(1, report.markedUsd);
        return (
          <div
            key={d}
            className={`relative overflow-hidden rounded-lg border p-3.5 ${
              d === 1 ? "border-orange/30 bg-orange/[0.045]" : "border-line bg-panel"
            }`}
          >
            <div className="flex items-center justify-between">
              <p className="label">{label}</p>
              <span className={`font-mono text-[9px] ${e.fullyExitable ? "text-green" : "text-amber"}`}>
                {e.fullyExitable ? "full" : `${fmtPctRaw(pct * 100, 0)} of value`}
              </span>
            </div>
            <p className={`mt-3 font-display text-[26px] leading-none tracking-[-0.05em] num ${d === 1 ? "text-orange" : "text-ink"}`}>
              {fmtUsd(e.realizableUsd)}
            </p>
            <p className="mt-1.5 font-mono text-[9px] text-faint">
              {fmtUsd(e.capacityUsd)} exited · {fmtPctRaw(e.haircutPct * 100, 1)} haircut
            </p>
            <div className="mt-3">
              <MiniBar value={e.capacityUsd} max={report.markedUsd} tone={tone} height={3} />
            </div>
          </div>
        );
      })}
    </div>
  );
}
