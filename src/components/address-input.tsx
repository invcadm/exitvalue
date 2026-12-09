"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Radio, Search } from "lucide-react";

export function AddressInput() {
  const [address, setAddress] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const value = address.trim();
    if (!/^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(value)) {
      setError("That is not a base58 Solana address.");
      return;
    }
    setError(null);
    setLoading(true);
    router.push(`/t/${value}`);
  }

  return (
    <form onSubmit={submit} className="rounded-xl border border-line bg-white p-3 shadow-[0_1px_2px_rgba(11,13,18,0.04)]">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex min-w-0 flex-1 items-center gap-2">
          <Radio className="ml-1 size-3.5 shrink-0 text-accent" />
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Paste any Solana wallet address for live mode"
            className="input h-9 border-0 bg-transparent px-0 focus:shadow-none"
            aria-label="Solana wallet address"
            spellCheck={false}
          />
        </div>
        <button type="submit" disabled={loading} className="btn-primary h-9 shrink-0 gap-1.5 px-3 text-[11px]">
          <Search className="size-3.5" />
          {loading ? "Loading…" : "Load wallet"}
        </button>
      </div>
      <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <p className="font-mono text-[9px] text-faint">
          Live mode needs a server-side CoinGecko key. Presets below work offline.
        </p>
        <p className="font-mono text-[9px] text-faint">read-only · no signing required</p>
      </div>
      {error ? <p className="mt-1.5 text-[10px] text-amber">{error}</p> : null}
    </form>
  );
}
