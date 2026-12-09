import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const treasurySnapshots = sqliteTable(
  "treasury_snapshots",
  {
    id: text("id").primaryKey(),
    address: text("address"),
    source: text("source").notNull().default("live"),
    fetchedAt: integer("fetched_at").notNull(),
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  },
  (t) => [index("treasury_fetched_idx").on(t.fetchedAt)],
);

export const rawResponses = sqliteTable(
  "raw_responses",
  {
    id: text("id").primaryKey(),
    endpoint: text("endpoint").notNull(),
    params: text("params", { mode: "json" }).$type<Record<string, unknown>>(),
    status: integer("status").notNull().default(200),
    body: text("body", { mode: "json" }).$type<unknown>(),
    fetchedAt: integer("fetched_at").notNull(),
  },
  (t) => [index("raw_endpoint_idx").on(t.endpoint, t.fetchedAt)],
);

export const riskRuns = sqliteTable(
  "risk_runs",
  {
    id: text("id").primaryKey(),
    treasuryId: text("treasury_id").notNull(),
    createdAt: integer("created_at").notNull(),
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  },
  (t) => [index("risk_treasury_idx").on(t.treasuryId, t.createdAt)],
);

export const assumptions = sqliteTable("assumptions", {
  id: text("id").primaryKey(),
  treasuryId: text("treasury_id").notNull(),
  payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  updatedAt: integer("updated_at").notNull(),
});

export const decisionLog = sqliteTable(
  "decision_log",
  {
    id: text("id").primaryKey(),
    treasuryId: text("treasury_id").notNull(),
    createdAt: integer("created_at").notNull(),
    signer: text("signer").notNull(),
    memoHash: text("memo_hash").notNull(),
    signature: text("signature").notNull(),
    verified: integer("verified", { mode: "boolean" }).notNull().default(false),
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  },
  (t) => [
    index("decision_treasury_idx").on(t.treasuryId, t.createdAt),
    index("decision_created_idx").on(t.createdAt),
    uniqueIndex("decision_sig_uq").on(t.treasuryId, t.signature),
  ],
);

export const jupiterQuotes = sqliteTable(
  "jupiter_quotes",
  {
    id: text("id").primaryKey(),
    inputMint: text("input_mint").notNull(),
    outputMint: text("output_mint").notNull(),
    amount: text("amount").notNull(),
    quotedAt: integer("quoted_at").notNull(),
    payload: text("payload", { mode: "json" }).$type<unknown>().notNull(),
  },
  (t) => [index("quotes_mints_idx").on(t.inputMint, t.outputMint, t.quotedAt)],
);
