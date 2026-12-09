"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import bs58 from "bs58";

type InjectedProvider = {
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey?: { toString(): string } } | void>;
  disconnect?: () => Promise<void>;
  signMessage?: (
    message: Uint8Array,
    encoding?: string,
  ) => Promise<Uint8Array | { signature: Uint8Array }>;
  publicKey?: { toString(): string } | null;
  isPhantom?: boolean;
  isSolflare?: boolean;
  isBackpack?: boolean;
  on?: (event: string, handler: (publicKey: { toString(): string } | null) => void) => void;
  off?: (event: string, handler: (publicKey: { toString(): string } | null) => void) => void;
};

declare global {
  interface Window {
    phantom?: { solana?: InjectedProvider };
    solflare?: InjectedProvider;
    backpack?: InjectedProvider;
  }
}

type WalletState = {
  address: string | null;
  providerName: string | null;
  connecting: boolean;
  error: string | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  signMessage: (message: string) => Promise<{ signature: string; signer: string }>;
};

const WalletContext = createContext<WalletState | null>(null);

function pickProvider(): { provider: InjectedProvider; name: string } | null {
  if (typeof window === "undefined") return null;
  if (window.phantom?.solana?.isPhantom) return { provider: window.phantom.solana, name: "Phantom" };
  if (window.solflare?.isSolflare) return { provider: window.solflare, name: "Solflare" };
  if (window.backpack?.isBackpack) return { provider: window.backpack, name: "Backpack" };
  if (window.phantom?.solana) return { provider: window.phantom.solana, name: "Phantom" };
  if (window.solflare) return { provider: window.solflare, name: "Solflare" };
  if (window.backpack) return { provider: window.backpack, name: "Backpack" };
  return null;
}

export function WalletProvider({ children }: { children: ReactNode }) {
  const [address, setAddress] = useState<string | null>(null);
  const [providerName, setProviderName] = useState<string | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const picked = pickProvider();
    if (!picked) return;
    setProviderName(picked.name);
    const onAccountChanged = (key: { toString(): string } | null) => {
      setAddress(key ? key.toString() : null);
    };
    picked.provider.on?.("accountChanged", onAccountChanged);
    picked.provider
      .connect({ onlyIfTrusted: true })
      .then((res) => {
        const key = res && "publicKey" in res ? res.publicKey : picked.provider.publicKey;
        if (key) setAddress(key.toString());
      })
      .catch(() => {
        // Not trusted yet; the user can connect explicitly.
      });
    return () => picked.provider.off?.("accountChanged", onAccountChanged);
  }, []);

  const connect = useCallback(async () => {
    setError(null);
    const picked = pickProvider();
    if (!picked) {
      setError("No Solana wallet detected. Install Phantom or Solflare, then reload.");
      return;
    }
    setConnecting(true);
    try {
      const res = await picked.provider.connect();
      const key = res && "publicKey" in res ? res.publicKey : picked.provider.publicKey;
      if (!key) throw new Error("Wallet returned no public key.");
      setAddress(key.toString());
      setProviderName(picked.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Wallet connection was rejected.");
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(async () => {
    const picked = pickProvider();
    try {
      await picked?.provider.disconnect?.();
    } catch {
      // ignore
    }
    setAddress(null);
  }, []);

  const signMessage = useCallback(
    async (message: string) => {
      const picked = pickProvider();
      if (!picked || !picked.provider.signMessage) {
        throw new Error("This wallet does not support message signing.");
      }
      const bytes = new TextEncoder().encode(message);
      const result = await picked.provider.signMessage(bytes, "utf8");
      const signature = result instanceof Uint8Array ? result : result.signature;
      if (!signature) throw new Error("Wallet returned no signature.");
      // Read the live key at signing time; the account may have changed inside
      // the wallet after the initial connection.
      const signer = picked.provider.publicKey?.toString();
      if (!signer) throw new Error("Wallet is not connected.");
      if (signer !== address) setAddress(signer);
      return { signature: bs58.encode(signature), signer };
    },
    [address],
  );

  const value = useMemo<WalletState>(
    () => ({ address, providerName, connecting, error, connect, disconnect, signMessage }),
    [address, providerName, connecting, error, connect, disconnect, signMessage],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useWallet(): WalletState {
  const ctx = useContext(WalletContext);
  if (!ctx) throw new Error("useWallet must be used inside WalletProvider");
  return ctx;
}
