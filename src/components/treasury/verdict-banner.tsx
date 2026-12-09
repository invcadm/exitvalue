import Link from "next/link";
import { ArrowUpRight, CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import { Flag, RiskPill } from "@/components/ui";
import type { RiskReport } from "@/lib/types";

export function VerdictBanner({ report }: { report: RiskReport }) {
  const level = report.verdict.level;
  const tone =
    level === "red"
      ? "border-red/35 bg-red/[0.07]"
      : level === "amber"
        ? "border-amber/35 bg-amber/[0.07]"
        : "border-green/35 bg-green/[0.07]";
  const text = level === "red" ? "text-red" : level === "amber" ? "text-amber" : "text-green";
  const failedRed = report.verdict.rules.filter((r) => r.level === "red" && !r.pass);
  const failedAmber = report.verdict.rules.filter((r) => r.level === "amber" && !r.pass);
  const unchecked = report.verdict.rules.filter((r) => !r.available).length;

  return (
    <div className={`rounded-xl border p-4 sm:p-5 ${tone}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className={`mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full border ${level === "red" ? "border-red/40 text-red" : level === "amber" ? "border-amber/40 text-amber" : "border-green/40 text-green"}`}>
            {level === "green" ? <CircleCheck className="size-4" /> : level === "amber" ? <TriangleAlert className="size-4" /> : <CircleX className="size-4" />}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className={`font-mono text-[11px] font-semibold uppercase tracking-[0.18em] ${text}`}>
                Verdict {level}
              </span>
              <RiskPill level={level}>
                {failedRed.length} red · {failedAmber.length} amber
                {unchecked > 0 ? ` · ${unchecked} unchecked` : ""}
              </RiskPill>
            </div>
            <p className="mt-1.5 max-w-3xl font-display text-lg leading-tight tracking-[-0.03em] sm:text-xl">
              {report.verdict.headline}
            </p>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {failedRed.slice(0, 2).map((r) => (
                <Flag key={r.id} tone="red">{r.label}</Flag>
              ))}
              {failedAmber.slice(0, 2).map((r) => (
                <Flag key={r.id} tone="amber">{r.label}</Flag>
              ))}
              {!failedRed.length && !failedAmber.length ? (
                <Flag tone={unchecked > 0 ? "amber" : "green"}>
                  {unchecked > 0
                    ? `${6 - unchecked}/6 rules checked`
                    : "All six rules pass"}
                </Flag>
              ) : null}
              {unchecked > 0 ? <Flag tone="amber">{unchecked} not checked</Flag> : null}
            </div>
          </div>
        </div>
        <Link href={`/t/${report.treasuryId}/memo`} className="btn h-8 gap-1.5 px-2.5 text-[10px]">
          Signed memo <ArrowUpRight className="size-3" />
        </Link>
      </div>
    </div>
  );
}
