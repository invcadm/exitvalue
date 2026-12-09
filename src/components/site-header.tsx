import Link from "next/link";
import { Github } from "lucide-react";
import { Logo } from "@/components/logo";
import { WalletButton } from "@/components/wallet/wallet-button";
import { fmtTime } from "@/lib/format";

export function SiteHeader({
  mode,
  generatedAt,
}: {
  mode: "fixture" | "live";
  generatedAt: string;
}) {
  return (
    <>
      <div className="border-b border-[#dfe6ff] bg-[#eef2ff] px-4 py-2 text-center text-[11px] tracking-[0.01em] text-[#2b4bb5]">
        <span className="sm:hidden">Treasury risk desk · read-only · no transactions</span>
        <span className="hidden sm:inline">Treasury risk desk — live model on the CoinGecko snapshot, read-only, no transactions</span>
      </div>
      <header className="sticky top-0 z-40 border-b border-line bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 w-full max-w-[1280px] items-center justify-between gap-3 px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-6">
            <Link href="/" className="shrink-0" aria-label="ExitValue home">
              <Logo />
            </Link>
          </div>

          <nav className="hidden items-center gap-6 md:flex" aria-label="Main">
            <Link href="/#treasuries" className="text-[13px] text-muted transition-colors hover:text-ink">
              Treasuries
            </Link>
            <Link href="/methodology" className="text-[13px] text-muted transition-colors hover:text-ink">
              Methodology
            </Link>
            <Link href="/t/atlas-dao/validation" className="text-[13px] text-muted transition-colors hover:text-ink">
              Validation
            </Link>
            <a
              href="https://github.com/invcadm/exitvalue"
              target="_blank"
              rel="noreferrer"
              className="text-muted transition-colors hover:text-ink"
              aria-label="GitHub repository"
            >
              <Github className="size-3.5" />
            </a>
          </nav>

          <div className="flex items-center gap-3">
            <span
              className={`pill hidden sm:inline-flex ${mode === "live" ? "pill-green" : "pill-orange"}`}
              title={
                mode === "live"
                  ? "Live CoinGecko ingest is enabled; presets still use the committed snapshot."
                  : "Running on the committed CoinGecko snapshot. No key required."
              }
            >
              <span className={`size-1.5 rounded-full ${mode === "live" ? "bg-green pulse-dot" : "bg-accent"}`} />
              {mode === "live" ? "Live ready" : "Snapshot"}
            </span>
            <span className="hidden font-mono text-[9px] uppercase tracking-[0.1em] text-faint xl:inline">
              snapshot {fmtTime(generatedAt)}
            </span>
            <WalletButton compact />
          </div>
        </div>
      </header>
    </>
  );
}
