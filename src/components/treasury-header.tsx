import Link from "next/link";
import { ArrowUpRight, Database, ExternalLink, FileSignature, Wallet } from "lucide-react";
import { CopyButton } from "@/components/copy-button";
import { QueryLink } from "@/components/query-link";
import { Flag } from "@/components/ui";
import { fmtTime } from "@/lib/format";
import type { TreasurySnapshot } from "@/lib/types";

export function TreasuryHeader({ treasury }: { treasury: TreasurySnapshot }) {
  const sourceLabel =
    treasury.kind === "live"
      ? "Live CoinGecko ingest"
      : treasury.source === "hypothetical"
        ? "Hypothetical treasury"
        : treasury.source === "coingecko"
          ? "CoinGecko snapshot"
          : "Snapshot";
  return (
    <div className="border-b border-line pb-5 pt-6">
      <div className="flex flex-wrap items-center gap-2 font-mono text-[9px] uppercase tracking-[0.14em] text-faint">
        <Link href="/" className="hover:text-muted">
          treasuries
        </Link>
        <span>/</span>
        <span className="text-muted">{treasury.id}</span>
        <span className="ml-1 inline-flex items-center gap-1">
          <Database className="size-3" /> {sourceLabel}
        </span>
      </div>

      <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="font-display text-[30px] leading-none tracking-[-0.05em] sm:text-[38px]">
              {treasury.name}
            </h1>
            <Flag tone={treasury.kind === "live" ? "green" : "neutral"}>
              {treasury.kind === "live" ? "LIVE" : "PRESET"}
            </Flag>
          </div>
          <p className="mt-2 max-w-[760px] text-[12px] leading-relaxed text-muted">
            {treasury.description}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <QueryLink href={`/t/${treasury.id}/memo`} className="btn h-8 gap-2 px-2.5 text-[11px]">
            <FileSignature className="size-3.5" /> Sign memo
          </QueryLink>
          <QueryLink href={`/api/treasury/${treasury.id}`} className="btn h-8 gap-2 px-2.5 text-[11px]" target="_blank">
            JSON <ExternalLink className="size-3" />
          </QueryLink>
        </div>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 font-mono text-[10px] text-faint">
        {treasury.address ? (
          <span className="flex items-center gap-1.5">
            <Wallet className="size-3" />
            <span className="text-muted">{treasury.address}</span>
            <CopyButton text={treasury.address} label="copy" className="btn h-6 px-1.5 text-[9px]" />
          </span>
        ) : (
          <span className="flex items-center gap-1.5">
            <Wallet className="size-3" /> hypothetical · no on-chain address
          </span>
        )}
        <span>snapshot {fmtTime(treasury.fetchedAt)}</span>
        <span>{treasury.holdings.length} modeled holdings</span>
        {treasury.reconciliation ? (
          <span className="text-green">
            RPC reconciled: {treasury.reconciliation.filter((r) => r.status === "match").length}/{treasury.reconciliation.length}
          </span>
        ) : null}
        <a
          href="https://www.coingecko.com/en/api"
          target="_blank"
          rel="noreferrer"
          className="ml-auto flex items-center gap-1 text-faint hover:text-muted"
        >
          Data by CoinGecko <ArrowUpRight className="size-3" />
        </a>
      </div>
    </div>
  );
}
