"use client";

import { useState } from "react";
import { CheckCircle2, Download, FileSignature, Loader2, ShieldCheck, Wallet, XCircle } from "lucide-react";
import { useWallet } from "@/components/wallet/wallet-provider";
import { CopyButton } from "@/components/copy-button";
import { Flag, Panel } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type { MemoPayload } from "@/lib/types";

function shortHash(hash: string): string {
  return `${hash.slice(0, 10)}…${hash.slice(-8)}`;
}

function download(filename: string, text: string, type: string) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function MemoSigner({
  treasuryId,
  memo,
  memoHash,
  initialDecisions,
}: {
  treasuryId: string;
  memo: string;
  memoHash: string;
  initialDecisions: MemoPayload[];
}) {
  const { address, providerName, connecting, connect, signMessage, error: walletError } = useWallet();
  const [signing, setSigning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [decisions, setDecisions] = useState<MemoPayload[]>(initialDecisions);
  const [justSigned, setJustSigned] = useState<MemoPayload | null>(null);

  async function sign() {
    setError(null);
    setSigning(true);
    try {
      const { signature, signer } = await signMessage(memo);
      const res = await fetch("/api/decision", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          treasuryId,
          memo,
          memoHash,
          signer,
          signature,
          wallet: providerName ?? undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error ?? "Signature verification failed.");
      const entry = json.entry as MemoPayload;
      setDecisions((d) => [entry, ...d]);
      setJustSigned(entry);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Signing failed.");
    } finally {
      setSigning(false);
    }
  }

  return (
    <div className="space-y-3">
      <Panel className="p-4">
        <div className="flex items-center justify-between">
          <p className="label">Sign this memo</p>
          <Flag tone="neutral">ed25519</Flag>
        </div>
        <p className="mt-2 text-[11px] leading-relaxed text-muted">
          The wallet signs the exact text below. The server verifies the signature against the
          signer and stores the decision. No transaction is created; nothing is approved for trading.
        </p>

        <div className="mt-3 rounded border border-line bg-bg/50 p-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="label">Memo hash</span>
            <CopyButton text={memoHash} label="copy" className="btn h-6 px-1.5 text-[9px]" />
          </div>
          <p className="mt-1 break-all font-mono text-[10px] text-muted">{memoHash}</p>
        </div>

        {address ? (
          <div className="mt-3 flex items-center gap-2 rounded border border-green/25 bg-green/5 px-2.5 py-2">
            <span className="size-1.5 rounded-full bg-green pulse-dot" />
            <span className="font-mono text-[10px] text-green">
              {providerName ?? "Wallet"} · {address.slice(0, 4)}…{address.slice(-4)}
            </span>
          </div>
        ) : (
          <div className="mt-3 flex items-center gap-2 rounded border border-line2 bg-panel2 px-2.5 py-2">
            <Wallet className="size-3.5 text-muted" />
            <span className="text-[11px] text-muted">Connect Phantom, Solflare or Backpack to sign.</span>
          </div>
        )}

        {address ? (
          <button
            type="button"
            onClick={() => void sign()}
            disabled={signing}
            className="btn-primary mt-3 w-full"
          >
            {signing ? <Loader2 className="size-3.5 animate-spin" /> : <FileSignature className="size-3.5" />}
            {signing ? "Signing…" : "Sign memo"}
          </button>
        ) : (
          <button
            type="button"
            onClick={() => void connect()}
            disabled={connecting}
            className="btn-primary mt-3 w-full"
          >
            <Wallet className="size-3.5" />
            {connecting ? "Connecting…" : "Connect wallet"}
          </button>
        )}

        {walletError ? <p className="mt-2 text-[10px] leading-relaxed text-amber">{walletError}</p> : null}
        {error ? <p className="mt-2 text-[10px] leading-relaxed text-red">{error}</p> : null}

        {justSigned ? (
          <div className="mt-3 rounded border border-green/30 bg-green/5 p-3">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="size-3.5 text-green" />
              <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-green">Signature verified</p>
            </div>
            <p className="mt-1 break-all font-mono text-[9px] text-muted">{justSigned.signature}</p>
            <p className="mt-1 font-mono text-[9px] text-faint">{fmtTime(justSigned.createdAt)}</p>
          </div>
        ) : null}

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            className="btn h-8 gap-1.5 text-[10px]"
            onClick={() => download(`${treasuryId}-memo.md`, memo, "text/markdown")}
          >
            <Download className="size-3" /> Markdown
          </button>
          <button
            type="button"
            className="btn h-8 gap-1.5 text-[10px]"
            onClick={() =>
              download(
                `${treasuryId}-memo.json`,
                JSON.stringify({ treasuryId, memo, memoHash, signature: justSigned?.signature ?? null, signer: justSigned?.signer ?? null }, null, 2),
                "application/json",
              )
            }
          >
            <Download className="size-3" /> JSON
          </button>
        </div>
        <div className="mt-2">
          <CopyButton text={memo} label="Copy memo text" className="btn h-8 w-full gap-1.5 text-[10px]" />
        </div>
      </Panel>

      <Panel className="p-4">
        <div className="flex items-center justify-between">
          <p className="label">Decision log</p>
          <span className="font-mono text-[9px] text-faint">{decisions.length} entries</span>
        </div>
        {decisions.length === 0 ? (
          <p className="mt-3 text-[11px] leading-relaxed text-faint">
            No signed memos yet. The log persists in SQLite; signatures are re-verified against the
            exact memo text that was signed.
          </p>
        ) : (
          <div className="mt-3 space-y-2">
            {decisions.map((d, i) => (
              <div key={`${d.signature.slice(0, 12)}-${i}`} className="rounded border border-line bg-bg/40 p-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="flex items-center gap-1 font-mono text-[9px]">
                    {d.verified ? <CheckCircle2 className="size-3 text-green" /> : <XCircle className="size-3 text-red" />}
                    <span className={d.verified ? "text-green" : "text-red"}>{d.verified ? "verified" : "invalid"}</span>
                  </span>
                  <span className="font-mono text-[8px] text-faint">{fmtTime(d.createdAt)}</span>
                </div>
                <p className="mt-1 truncate font-mono text-[9px] text-muted">{d.signer.slice(0, 6)}…{d.signer.slice(-6)}</p>
                <p className="mt-0.5 truncate font-mono text-[8px] text-faint">{shortHash(d.memoHash)}</p>
              </div>
            ))}
          </div>
        )}
        <div className="mt-3 flex items-start gap-2 rounded border border-line bg-panel2 p-2.5">
          <ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-green" />
          <p className="text-[9px] leading-relaxed text-faint">
            Read-only. No custody, no transaction, no funds moved. The signature is an audit receipt
            for the memo text, not an approval to trade, and it does not prove control of the
            treasury.
          </p>
        </div>
      </Panel>
    </div>
  );
}
