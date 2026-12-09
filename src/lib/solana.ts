import "server-only";
import { Connection, PublicKey } from "@solana/web3.js";
import type { ReconciliationRow } from "@/lib/types";

export function rpcUrl(): string | null {
  return (
    process.env.HELIUS_RPC_URL?.trim() ||
    process.env.SOLANA_RPC_URL?.trim() ||
    null
  );
}

export function isValidAddress(address: string): boolean {
  try {
    const key = new PublicKey(address);
    return key.toBase58() === address;
  } catch {
    return false;
  }
}

const SOL_MINT = "So11111111111111111111111111111111111111112";
const NATIVE_SOL = "11111111111111111111111111111111";

/**
 * Read-only reconciliation. No transactions, no signing, no custody.
 * Returns null if no RPC is configured or the endpoint is unreachable.
 */
export type ReconcileHolding = {
  mint: string;
  symbol: string;
  amount: number;
  valueUsd: number;
};

export async function reconcileHoldings(
  address: string,
  holdings: ReconcileHolding[],
): Promise<ReconciliationRow[] | null> {
  const url = rpcUrl();
  if (!url || !isValidAddress(address)) return null;
  const connection = new Connection(url, {
    commitment: "confirmed",
    fetch: (input: RequestInfo | URL, init?: RequestInit) =>
      fetch(input, { ...init, signal: AbortSignal.timeout(5_000) }),
  });

  try {
    const rows: ReconciliationRow[] = [];
    const deadline = Date.now() + 15_000;
    for (const holding of holdings.slice(0, 10)) {
      if (Date.now() > deadline) return null;
      if (holding.mint === SOL_MINT || holding.mint === NATIVE_SOL) {
        const lamports = await connection.getBalance(new PublicKey(address));
        const rpcAmount = lamports / 1e9;
        rows.push({
          symbol: holding.symbol,
          mint: SOL_MINT,
          coingecko: holding.amount,
          rpc: rpcAmount,
          diffPct:
            holding.amount > 0
              ? ((rpcAmount - holding.amount) / holding.amount) * 100
              : 0,
          valueUsd: holding.valueUsd,
          status:
            Math.abs(rpcAmount - holding.amount) / Math.max(1e-9, holding.amount) < 0.005
              ? "match"
              : "diff",
          note: "Native SOL via getBalance.",
        });
        continue;
      }

      const accounts = await connection.getParsedTokenAccountsByOwner(
        new PublicKey(address),
        { mint: new PublicKey(holding.mint) },
      );
      const rpcAmount = accounts.value.reduce(
        (s, a) => s + (a.account.data.parsed?.info?.tokenAmount?.uiAmount ?? 0),
        0,
      );
      rows.push({
        symbol: holding.symbol,
        mint: holding.mint,
        coingecko: holding.amount,
        rpc: rpcAmount,
        diffPct:
          holding.amount > 0
            ? ((rpcAmount - holding.amount) / holding.amount) * 100
            : 0,
        valueUsd: holding.valueUsd,
        status:
          Math.abs(rpcAmount - holding.amount) / Math.max(1e-9, holding.amount) < 0.005
            ? "match"
            : "diff",
        note: `${accounts.value.length} token account${accounts.value.length === 1 ? "" : "s"} via getTokenAccountsByOwner.`,
      });
    }
    return rows;
  } catch {
    return null;
  }
}
