import Link from "next/link";
import { LogoMark } from "@/components/logo";

export function SiteFooter() {
  return (
    <footer className="mt-24 border-t border-line bg-[#fbfcff]">
      <div className="mx-auto grid w-full max-w-[1280px] gap-10 px-4 py-14 sm:px-6 lg:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <div className="flex items-center gap-2.5">
            <LogoMark className="size-6 text-ink" />
            <span className="font-display text-[15px] font-semibold tracking-[-0.03em]">ExitValue</span>
          </div>
          <p className="mt-5 max-w-md font-display text-[26px] leading-[1.1] tracking-[-0.045em]">
            Your treasury screen says
            <span className="text-muted"> marked value.</span>
            <br />
            <span className="italic font-normal text-muted">The market pays for what it can absorb.</span>
          </p>
          <p className="mt-5 max-w-sm text-[12px] leading-relaxed text-faint">
            Read-only risk estimates. No transactions, no custody, no funds moved.
            Not investment advice. Values are model outputs, not executable quotes.
          </p>
        </div>

        <div>
          <p className="label">Product</p>
          <div className="mt-3 flex flex-col gap-2 text-[12px]">
            <Link href="/#treasuries" className="text-muted hover:text-ink">
              Demo treasuries
            </Link>
            <Link href="/t/atlas-dao" className="text-muted hover:text-ink">
              Atlas DAO dashboard
            </Link>
            <Link href="/t/bonk-whale" className="text-muted hover:text-ink">
              Top BONK holder
            </Link>
            <Link href="/t/liquid-foundation" className="text-muted hover:text-ink">
              Liquid foundation
            </Link>
            <Link href="/methodology" className="text-muted hover:text-ink">
              Methodology & assumptions
            </Link>
          </div>
        </div>

        <div>
          <p className="label">Data & code</p>
          <div className="mt-3 flex flex-col gap-2 text-[12px]">
            <a
              href="https://www.coingecko.com/en/api"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink"
            >
              Data by CoinGecko
            </a>
            <a
              href="https://solana.com"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink"
            >
              Built on Solana
            </a>
            <a
              href="https://github.com/invcadm/exitvalue"
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-ink"
            >
              GitHub
            </a>
            <Link href="/api/health" className="text-muted hover:text-ink">
              Health / mode
            </Link>
          </div>
        </div>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex w-full max-w-[1280px] flex-col gap-2 px-4 py-5 font-mono text-[9px] uppercase tracking-[0.1em] text-faint sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>CoinGecko Onchain API · Solana RPC · Jupiter validation</span>
          <span>Read + sign only · No keys in the client</span>
        </div>
      </div>
    </footer>
  );
}
