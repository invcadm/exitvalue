import crypto from "node:crypto";
import { desc, eq } from "drizzle-orm";
import { getDb } from "./index";
import {
  assumptions,
  decisionLog,
  jupiterQuotes,
  rawResponses,
  riskRuns,
  treasurySnapshots,
} from "./schema";
import type { Assumptions, MemoPayload, RiskReport, TreasurySnapshot } from "@/lib/types";

export function saveTreasurySnapshot(snapshot: TreasurySnapshot): void {
  const db = getDb();
  const values = {
    id: snapshot.id,
    address: snapshot.address ?? null,
    source: snapshot.source,
    fetchedAt: Date.now(),
    payload: snapshot,
  };
  db.insert(treasurySnapshots)
    .values(values)
    .onConflictDoUpdate({
      target: treasurySnapshots.id,
      set: {
        address: values.address,
        source: values.source,
        fetchedAt: values.fetchedAt,
        payload: values.payload,
      },
    })
    .run();
}

export function getTreasurySnapshot(id: string): TreasurySnapshot | null {
  const rows = getDb()
    .select()
    .from(treasurySnapshots)
    .where(eq(treasurySnapshots.id, id))
    .limit(1)
    .all();
  if (!rows.length) return null;
  return rows[0].payload as TreasurySnapshot;
}

export function saveRiskRun(report: RiskReport): void {
  getDb()
    .insert(riskRuns)
    .values({
      id: crypto.randomUUID(),
      treasuryId: report.treasuryId,
      createdAt: Date.now(),
      payload: report,
    })
    .run();
}

export function saveAssumptions(treasuryId: string, payload: Assumptions): void {
  getDb()
    .insert(assumptions)
    .values({
      id: treasuryId,
      treasuryId,
      payload,
      updatedAt: Date.now(),
    })
    .onConflictDoUpdate({
      target: assumptions.id,
      set: { payload, updatedAt: Date.now() },
    })
    .run();
}

export function getAssumptions(treasuryId: string): Assumptions | null {
  const rows = getDb()
    .select()
    .from(assumptions)
    .where(eq(assumptions.treasuryId, treasuryId))
    .limit(1)
    .all();
  return rows.length ? (rows[0].payload as Assumptions) : null;
}

export function saveDecision(payload: MemoPayload): void {
  getDb()
    .insert(decisionLog)
    .values({
      id: crypto.randomUUID(),
      treasuryId: payload.treasuryId,
      createdAt: payload.createdAt,
      signer: payload.signer,
      memoHash: payload.memoHash,
      signature: payload.signature,
      verified: payload.verified,
      payload,
    })
    .run();
}

export function listDecisions(treasuryId: string): MemoPayload[] {
  return getDb()
    .select()
    .from(decisionLog)
    .where(eq(decisionLog.treasuryId, treasuryId))
    .orderBy(desc(decisionLog.createdAt))
    .limit(20)
    .all()
    .map((r) => r.payload as MemoPayload);
}

export function logRawResponse(
  endpoint: string,
  params: Record<string, unknown>,
  body: unknown,
  status = 200,
): void {
  getDb()
    .insert(rawResponses)
    .values({
      id: crypto.randomUUID(),
      endpoint,
      params,
      status,
      body,
      fetchedAt: Date.now(),
    })
    .run();
}

export function saveJupiterQuote(
  inputMint: string,
  outputMint: string,
  amount: string,
  payload: unknown,
): void {
  getDb()
    .insert(jupiterQuotes)
    .values({
      id: crypto.randomUUID(),
      inputMint,
      outputMint,
      amount,
      quotedAt: Date.now(),
      payload,
    })
    .run();
}
