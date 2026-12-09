import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { FileText, LockKeyhole } from "lucide-react";
import { MemoSigner } from "@/components/treasury/memo-signer";
import { Flag, Panel } from "@/components/ui";
import { buildValidationSummary } from "@/lib/fixtures";
import { buildMemo, hashMemo, verifyMemoSignature } from "@/lib/memo";
import { riskFor } from "@/lib/risk";
import { loadTreasury, queryToParams, TreasuryNotFoundError } from "@/lib/treasury";
import { listDecisions } from "@/lib/db/queries";
import { fmtPctRaw, fmtUsd, fmtUsdExact } from "@/lib/format";
import type { MemoPayload } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Risk memo" };

export default async function MemoPage({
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
  const validation = treasury.kind === "preset" ? buildValidationSummary() : null;
  const memo = buildMemo(treasury, report, validation);
  const memoHash = hashMemo(memo);

  let decisions: MemoPayload[] = [];
  let dbError: string | null = null;
  try {
    decisions = listDecisions(treasury.id).map((d) => ({
      ...d,
      verified: d.verified && verifyMemoSignature({ memo: d.memo, signature: d.signature, signer: d.signer }),
    }));
  } catch (err) {
    console.error("decision_log_read_failed", err instanceof Error ? err.message : err);
    dbError = "Decision log unavailable.";
  }

  const one = report.realizable["1"];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Signed risk memo</p>
          <h1 className="mt-2 font-display text-3xl leading-none tracking-[-0.05em] sm:text-4xl">
            The decision receipt
          </h1>
          <p className="mt-2 max-w-2xl text-[12px] leading-relaxed text-muted">
            A human-readable snapshot of the verdict, assumptions, exit values and validation.
            Signing writes an ed25519 audit entry. It does not move funds or approve a trade.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <span className={`pill ${report.verdict.level === "red" ? "pill-red" : report.verdict.level === "amber" ? "pill-amber" : "pill-green"}`}>
            {report.verdict.level} verdict
          </span>
          <span className="pill">{fmtUsd(report.markedUsd)} marked</span>
          <span className="pill pill-orange">{fmtUsd(one.realizableUsd)} 1d</span>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <Panel className="overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <FileText className="size-4 text-orange" />
              <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                exitvalue-risk-memo-v1.txt
              </span>
            </div>
            <div className="flex items-center gap-2">
              <Flag tone="neutral">canonical text</Flag>
              <span className="font-mono text-[9px] text-faint">{memo.split("\n").length} lines</span>
            </div>
          </div>
          <pre className="dark-code max-h-[720px] overflow-auto whitespace-pre-wrap break-words p-4 font-mono text-[10px] leading-[1.75] sm:p-5">
            {memo}
          </pre>
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3">
            <p className="font-mono text-[9px] text-faint">
              Data by CoinGecko · Solana RPC · Jupiter validation
            </p>
            <p className="font-mono text-[9px] text-faint">
              {report.var.available ? fmtPctRaw(report.var.var95Pct * 100, 1) : "n/a"} VaR95 ·{" "}
              {report.runway.monthsP50.toFixed(1)} mo runway p50
            </p>
          </div>
        </Panel>

        <div className="space-y-3">
          <MemoSigner
            treasuryId={treasury.id}
            memo={memo}
            memoHash={memoHash}
            initialDecisions={decisions}
          />

          <Panel className="p-4">
            <div className="flex items-center gap-2">
              <LockKeyhole className="size-3.5 text-green" />
              <p className="label">Why this signature means something</p>
            </div>
            <div className="mt-2 space-y-2 text-[10px] leading-relaxed text-muted">
              <p>
                The server hashes the exact memo with SHA-256, verifies the detached ed25519
                signature against the signer&apos;s public key, and only then writes the decision log.
              </p>
              <p>
                If the memo text changes, the hash changes and the old signature no longer verifies.
                That is the point.
              </p>
              <p>
                The treasury address is read-only. There is no transaction, no program, no custody,
                and no funds moved.
              </p>
            </div>
            <div className="mt-3 rounded border border-line bg-bg/50 p-2.5">
              <p className="label">Memo hash</p>
              <p className="mt-1 break-all font-mono text-[9px] text-muted">{memoHash}</p>
            </div>
          </Panel>

          {dbError ? (
            <Panel className="border-amber/30 p-4">
              <p className="label text-amber">Decision log unavailable</p>
              <p className="mt-1 text-[10px] leading-relaxed text-muted">{dbError}</p>
              <p className="mt-1 text-[9px] leading-relaxed text-faint">
                The memo can still be read. SQLite is only needed to persist signatures.
              </p>
            </Panel>
          ) : null}

          <Panel className="p-4">
            <p className="label">Snapshot facts</p>
            <div className="mt-2 space-y-1.5 font-mono text-[10px]">
              <div className="flex justify-between gap-2 border-b border-line/60 py-1">
                <span className="text-faint">Marked</span>
                <span>{fmtUsdExact(report.markedUsd)}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-line/60 py-1">
                <span className="text-faint">Realizable 1d</span>
                <span className="text-orange">{fmtUsdExact(one.realizableUsd)}</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-line/60 py-1">
                <span className="text-faint">Top holding</span>
                <span>{report.concentration.topTokenSymbol} {report.concentration.topTokenPct.toFixed(1)}%</span>
              </div>
              <div className="flex justify-between gap-2 border-b border-line/60 py-1">
                <span className="text-faint">Top-40</span>
                <span>{report.concentration.top40Known ? `${report.concentration.top40HolderPct.toFixed(1)}%` : "n/a"}</span>
              </div>
              <div className="flex justify-between gap-2 py-1">
                <span className="text-faint">Jupiter median</span>
                <span>{validation ? `${validation.policyMedianAbsErrorBps.toFixed(0)} bps` : "n/a"}</span>
              </div>
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
