"use client";

import Link from "next/link";
import { RotateCcw } from "lucide-react";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[60vh] w-full max-w-[720px] flex-col items-center justify-center px-4 text-center">
      <p className="eyebrow">Something broke</p>
      <h1 className="mt-3 font-display text-3xl tracking-[-0.05em]">The cockpit hit turbulence.</h1>
      <p className="mt-3 max-w-md text-[12px] leading-relaxed text-muted">
        An unexpected error occurred while computing the treasury. No transaction was created.
      </p>
      <div className="mt-6 flex gap-2">
        <button type="button" onClick={reset} className="btn-primary">
          <RotateCcw className="size-3.5" /> Retry
        </button>
        <Link href="/" className="btn">
          Back to treasuries
        </Link>
      </div>
      {error.digest ? (
        <p className="mt-4 font-mono text-[9px] text-faint">digest {error.digest}</p>
      ) : null}
    </div>
  );
}
