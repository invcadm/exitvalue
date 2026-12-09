"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { fmtPctRaw } from "@/lib/format";

export function AssumptionsDrawer({
  participation,
  burnUsd,
  paths,
}: {
  participation: number;
  burnUsd: number;
  paths: number;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const search = useSearchParams();
  const queryParticipation = Number(search.get("participation"));
  const queryBurn = Number(search.get("burn"));
  const queryPaths = Number(search.get("paths"));
  const resolvedParticipation =
    Number.isFinite(queryParticipation) && queryParticipation > 0
      ? Math.min(100, Math.max(0.1, queryParticipation))
      : participation;
  const resolvedBurn =
    search.has("burn") && Number.isFinite(queryBurn) && queryBurn >= 0
      ? Math.min(1_000_000_000_000, queryBurn)
      : burnUsd;
  const resolvedPaths =
    Number.isFinite(queryPaths) && queryPaths >= 500
      ? Math.min(3_000, queryPaths)
      : paths;

  const [open, setOpen] = useState(false);
  const [p, setP] = useState(resolvedParticipation);
  const [burn, setBurn] = useState(resolvedBurn);
  const [n, setN] = useState(resolvedPaths);

  useEffect(() => {
    setP(resolvedParticipation);
    setBurn(resolvedBurn);
    setN(resolvedPaths);
  }, [resolvedParticipation, resolvedBurn, resolvedPaths]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  function apply() {
    const params = new URLSearchParams(search.toString());
    params.set("participation", String(p));
    params.set("burn", String(Math.round(burn)));
    params.set("paths", String(n));
    router.push(`${pathname}?${params.toString()}`);
    setOpen(false);
  }

  function reset() {
    const params = new URLSearchParams(search.toString());
    params.delete("participation");
    params.delete("burn");
    params.delete("paths");
    const qs = params.toString();
    router.push(`${pathname}${qs ? `?${qs}` : ""}`);
    setOpen(false);
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label="Open assumptions"
        className="btn h-8 shrink-0 gap-2 px-2.5 font-mono text-[9px] uppercase tracking-[0.1em]"
      >
        <SlidersHorizontal className="size-3" />
        <span className="hidden sm:inline">{fmtPctRaw(p, 0)} cap</span>
      </button>

      {open ? (
        <div className="fixed inset-0 z-[80] flex justify-end">
          <button
            type="button"
            aria-label="Close assumptions"
            className="absolute inset-0 bg-black/60"
            onClick={() => setOpen(false)}
          />
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="assumptions-title"
            className="relative h-full w-full max-w-[440px] overflow-y-auto border-l border-line bg-bg2 p-5 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <div>
                <p className="eyebrow">Model controls</p>
                <h2 id="assumptions-title" className="mt-1.5 font-display text-xl tracking-[-0.04em]">
                  Assumptions
                </h2>
              </div>
              <button type="button" onClick={() => setOpen(false)} className="btn size-8 p-0" aria-label="Close">
                <X className="size-4" />
              </button>
            </div>

            <p className="mt-3 text-[12px] leading-relaxed text-muted">
              These inputs change the model, not the market. Every number on the page recomputes
              from the same CoinGecko snapshot.
            </p>

            <div className="mt-6 space-y-5">
              <label className="block">
                <span className="flex items-center justify-between">
                  <span className="label">Participation cap</span>
                  <span className="font-mono text-[12px] text-orange">{p}%</span>
                </span>
                <input
                  type="range"
                  min={1}
                  max={25}
                  step={1}
                  value={p}
                  onChange={(e) => setP(Number(e.target.value))}
                  className="mt-3 w-full accent-[var(--orange)]"
                />
                <span className="mt-1 flex justify-between font-mono text-[9px] text-faint">
                  <span>1% conservative</span>
                  <span>25% aggressive</span>
                </span>
              </label>

              <label className="block">
                <span className="label">Monthly burn (USD)</span>
                <input
                  type="number"
                  min={0}
                  step={10_000}
                  value={burn}
                  onChange={(e) => setBurn(Number(e.target.value))}
                  className="input mt-2"
                />
              </label>

              <label className="block">
                <span className="label">Bootstrap paths</span>
                <select
                  value={n}
                  onChange={(e) => setN(Number(e.target.value))}
                  className="input mt-2"
                >
                  {[500, 1000, 2000, 3000].map((v) => (
                    <option key={v} value={v}>
                      {v.toLocaleString()} paths
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <div className="mt-7 rounded border border-line bg-panel p-3">
              <p className="label">Fixed model assumptions</p>
              <div className="mt-2 space-y-1.5 font-mono text-[10px] leading-relaxed text-muted">
                <p>Depth: tape median if ≥50 usable fills, else pool reserve.</p>
                <p>Fees: pool tier where available, 30 bps fallback.</p>
                <p>Priority: 5 bps · fixed tx: $0.05 per token.</p>
                <p>Stablecoins: par minus 2 bps, not volume-capped.</p>
                <p>VaR: historical daily closes, 95%, 90-day window.</p>
                <p>Runway: 5-day block bootstrap, default 36-month cap.</p>
                <p>Holder concentration: top-40, CoinGecko cap.</p>
              </div>
            </div>

            <div className="mt-6 flex gap-2">
              <button type="button" onClick={apply} className="btn-primary flex-1">
                Recompute
              </button>
              <button type="button" onClick={reset} className="btn">
                Reset
              </button>
            </div>

            <p className="mt-4 text-[10px] leading-relaxed text-faint">
              The participation cap is the share of hourly volume you are willing to be.
              It uses the top pool&apos;s median hourly OHLCV where available, with a labeled
              24h-mean fallback for secondary pools. It is a policy choice, not a market constant.
            </p>
          </div>
        </div>
      ) : null}
    </>
  );
}
