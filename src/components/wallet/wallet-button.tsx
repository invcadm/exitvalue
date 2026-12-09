"use client";

import { useState } from "react";
import { LogOut, Wallet } from "lucide-react";
import { useWallet } from "@/components/wallet/wallet-provider";

function short(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

export function WalletButton({ compact = false }: { compact?: boolean }) {
  const { address, providerName, connecting, error, connect, disconnect } = useWallet();
  const [open, setOpen] = useState(false);

  if (address) {
    return (
      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="btn h-8 gap-2 border-green/30 bg-green/5 px-2.5 font-mono text-[10px] text-green"
          title={`${providerName ?? "Wallet"} connected. Click to disconnect.`}
        >
          <span className="size-1.5 rounded-full bg-green pulse-dot" />
          {short(address)}
        </button>
        {open ? (
          <div className="absolute right-0 top-10 z-50 w-64 panel p-3">
            <p className="label">Connected</p>
            <p className="mt-1 break-all font-mono text-[10px] text-muted">{address}</p>
            <p className="mt-2 text-[11px] text-faint">{providerName ?? "Solana wallet"} · read + sign only</p>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void disconnect();
              }}
              className="btn mt-3 w-full justify-start text-[11px]"
            >
              <LogOut className="size-3.5" /> Disconnect
            </button>
          </div>
        ) : null}
      </div>
    );
  }

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => void connect()}
        disabled={connecting}
        className={compact ? "btn h-8 px-2.5 text-[11px]" : "btn h-9 px-3 text-[11px]"}
        title={error ?? "Connect Phantom, Solflare or Backpack"}
      >
        <Wallet className="size-3.5" />
        {connecting ? "Connecting…" : "Connect"}
      </button>
      {error ? (
        <p className="absolute right-0 top-11 z-50 w-64 panel p-2 text-[11px] leading-relaxed text-amber">
          {error}
        </p>
      ) : null}
    </div>
  );
}
