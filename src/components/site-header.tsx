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
    <header className="sticky top-0 z-40 border-b border-line bg-bg/92">
      <div className="mx-auto flex h-14 w-full max-w-[1480px] items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-5">
          <Link href="/" className="shrink-0" aria-label="ExitValue home">
            <Logo />
          </Link>
          <span className="hidden h-4 w-px bg-line2 sm:block" />
          <p className="hidden truncate font-mono text-[10px] uppercase tracking-[0.14em] text-faint sm:block">
            Treasury risk desk
          </p>
        </div>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          <Link href="/#treasuries" className="btn-ghost">
            Treasuries
          </Link>
          <Link href="/methodology" className="btn-ghost">
            Methodology
          </Link>
          <Link href="/t/atlas-dao/validation" className="btn-ghost">
            Validation
          </Link>
          <a
            href="https://github.com/invcadm/exitvalue"
            target="_blank"
            rel="noreferrer"
            className="btn-ghost"
            aria-label="GitHub repository"
          >
            <Github className="size-3.5" />
          </a>
        </nav>

        <div className="flex items-center gap-2">
          <span
            className={`pill hidden sm:inline-flex ${mode === "live" ? "pill-green" : "pill-orange"}`}
            title={
              mode === "live"
                ? "Live CoinGecko data is enabled."
                : "Running on the committed CoinGecko snapshot. No key required."
            }
          >
            <span className={`size-1.5 rounded-full ${mode === "live" ? "bg-green pulse-dot" : "bg-orange"}`} />
            {mode === "live" ? "Live ready" : "Snapshot"}
          </span>
          <span className="hidden font-mono text-[10px] text-faint xl:inline">
            snapshot {fmtTime(generatedAt)}
          </span>
          <WalletButton compact />
        </div>
      </div>
      <div className="h-px w-full bg-gradient-to-r from-transparent via-orange/35 to-transparent" />
    </header>
  );
}
