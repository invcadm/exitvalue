"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Loader2, Radio, RefreshCw } from "lucide-react";
import { Panel } from "@/components/ui";
import { allocateAcrossPools } from "@/lib/engine/amm";
import { fmtBps, fmtUsd } from "@/lib/format";
import type { PoolSnapshot } from "@/lib/types";

type Token = {
  symbol: string;
  mint: string;
  decimals: number;
  priceUsd: number;
  pools: PoolSnapshot[];
};

type LiveResult = {
  jupiterImpactBps: number;
  modelImpactBps: number;
  errorBps: number | null;
  outUsd: number;
  routes: number;
  live: boolean;
};

export function LiveJupiterCheck({ tokens }: { tokens: Token[] }) {
  const [symbol, setSymbol] = useState(tokens[0]?.symbol ?? "SOL");
  const [size, setSize] = useState(50_000);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<LiveResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const requestRef = useRef(0);
  const abortRef = useRef<AbortController | null>(null);

  const token = tokens.find((t) => t.symbol === symbol) ?? tokens[0];

  useEffect(() => {
    // A selector change invalidates any in-flight quote.
    requestRef.current += 1;
    abortRef.current?.abort();
    setLoading(false);
    setResult(null);
    setError(null);
  }, [symbol, size]);

  const model = useMemo(() => {
    if (!token) return 0;
    const pools = token.pools
      .filter((p) => p.depthUsd > 0)
      .map((p) => ({ id: p.id, depthUsd: p.depthUsd, feeBps: p.feeBps, capUsd: size }));
    const alloc = allocateAcrossPools(pools, size);
    // priceImpactPct from Jupiter excludes LP fees; compare gross depth.
    const out = alloc.allocations.reduce(
      (s, a) => s + a.outUsd / Math.max(0.0001, 1 - a.feeBps / 10_000),
      0,
    );
    return size > 0 ? (1 - out / size) * 10_000 : 0;
  }, [token, size]);

  async function run() {
    if (!token) return;
    if (!(token.priceUsd > 0)) {
      setError("No usable price for this token.");
      return;
    }
    if (size > 1_000_000_000) {
      setError("Size is capped at $1B for the live quote.");
      return;
    }
    setLoading(true);
    setError(null);
    setResult(null);
    const requestId = ++requestRef.current;
    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;
    try {
      const amount = Math.max(1, Math.round((size / token.priceUsd) * 10 ** token.decimals)).toString();
      if (!/^\d{1,30}$/.test(amount)) throw new Error("Quote amount is out of range.");
      const res = await fetch("/api/jupiter-quote", {
        method: "POST",
        headers: { "content-type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          inputMint: token.mint,
          amount,
          sizeUsd: size,
          modelImpactBps: model,
          slippageBps: 100,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Jupiter quote failed.");
      if (requestRef.current !== requestId) return;
      setResult({
        jupiterImpactBps: json.jupiterImpactBps,
        modelImpactBps: json.modelImpactBps,
        errorBps: json.errorBps,
        outUsd: json.quote?.swapUsdValue ?? 0,
        routes: json.quote?.routes ?? 0,
        live: true,
      });
    } catch (err) {
      if (requestRef.current !== requestId || controller.signal.aborted) return;
      setError(err instanceof Error ? err.message : "Live quote failed.");
    } finally {
      if (requestRef.current === requestId) setLoading(false);
    }
  }

  if (!token) return null;

  return (
    <Panel className="p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <p className="label">Live Jupiter check</p>
            <span className="pill pill-green"><Radio className="size-3" /> executable quote</span>
          </div>
          <p className="mt-1.5 max-w-2xl text-[12px] leading-relaxed text-muted">
            Ask Jupiter for a fresh route at the same size and compare its price impact with gross
            model output. Jupiter excludes LP fees from <span className="font-mono text-ink">priceImpactPct</span>;
            the exit model charges them separately. The panel says <span className="text-ink">live</span> only
            when the quote returns.
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {tokens.map((t) => (
            <button
              key={t.symbol}
              type="button"
              onClick={() => {
                setSymbol(t.symbol);
                setResult(null);
              }}
              className={`h-7 rounded border px-2 font-mono text-[10px] ${
                t.symbol === symbol
                  ? "border-orange/45 bg-orange/10 text-orange"
                  : "border-line bg-panel2 text-muted hover:border-line2"
              }`}
            >
              {t.symbol}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-end">
        <label className="block sm:w-44">
          <span className="label">Size</span>
          <input
            type="number"
            min={1000}
            step={10_000}
            value={size}
            onChange={(e) => {
              setSize(Math.max(1000, Number(e.target.value)));
              setResult(null);
            }}
            className="input mt-1.5"
          />
        </label>
        <button type="button" onClick={() => void run()} disabled={loading} className="btn-primary h-9">
          {loading ? <Loader2 className="size-3.5 animate-spin" /> : <RefreshCw className="size-3.5" />}
          {loading ? "Quoting…" : "Get live quote"}
        </button>
        <div className="flex-1 rounded border border-line bg-bg/40 px-3 py-2">
          <p className="label">Model impact (all pools, no policy cap)</p>
          <p className="mt-0.5 font-mono text-[13px] num text-ink">{fmtBps(model)}</p>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded border border-amber/30 bg-amber/5 px-3 py-2 text-[11px] leading-relaxed text-amber">
          Live quote unavailable: {error}. The recorded validation above is still valid.
        </p>
      ) : null}

      {result ? (
        <div className={`mt-3 rounded border p-3 ${Math.abs(result.errorBps ?? 0) <= 100 ? "border-green/30 bg-green/5" : "border-amber/30 bg-amber/5"}`}>
          <div className="flex flex-wrap items-center gap-2">
            <span className="pill pill-green">live</span>
            <span className="font-mono text-[10px] text-muted">
              {token.symbol} · {fmtUsd(size)} · {result.routes} route{result.routes === 1 ? "" : "s"}
            </span>
            <span className={`ml-auto font-mono text-[10px] ${Math.abs(result.errorBps ?? 0) <= 100 ? "text-green" : "text-amber"}`}>
              {result.errorBps === null ? "n/a" : `${result.errorBps > 0 ? "+" : ""}${result.errorBps.toFixed(0)} bps error`}
            </span>
          </div>
          <div className="mt-2 grid grid-cols-3 gap-2">
            <div>
              <p className="label">Jupiter</p>
              <p className="mt-1 font-mono text-[13px] num text-ink">{fmtBps(result.jupiterImpactBps)}</p>
            </div>
            <div>
              <p className="label">Model</p>
              <p className="mt-1 font-mono text-[13px] num text-ink">{fmtBps(result.modelImpactBps)}</p>
            </div>
            <div>
              <p className="label">Jupiter out</p>
              <p className="mt-1 font-mono text-[13px] num text-ink">{fmtUsd(result.outUsd)}</p>
            </div>
          </div>
        </div>
      ) : null}

      <p className="mt-3 text-[9px] leading-relaxed text-faint">
        Jupiter routes across every pool it can see. The model uses the recorded pools only. If the
        live quote fails, the panel degrades to the committed snapshot instead of blocking the page.
      </p>
    </Panel>
  );
}
