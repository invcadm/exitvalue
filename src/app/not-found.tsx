import Link from "next/link";
import { ArrowUpRight } from "lucide-react";

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[760px] flex-col items-center justify-center px-4 text-center">
      <p className="eyebrow">404 / no such treasury</p>
      <h1 className="mt-3 font-display text-4xl tracking-[-0.055em]">
        That number does not exist.
      </h1>
      <p className="mt-3 max-w-md text-[12px] leading-relaxed text-muted">
        The treasury id is not a preset or a valid Solana address, or live mode is off. The demo
        treasuries work offline.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2">
        <Link href="/t/atlas-dao" className="btn-primary">
          Atlas DAO <ArrowUpRight className="size-3.5" />
        </Link>
        <Link href="/t/bonk-whale" className="btn">
          Top BONK holder
        </Link>
        <Link href="/t/liquid-foundation" className="btn">
          Liquid foundation
        </Link>
      </div>
    </div>
  );
}
