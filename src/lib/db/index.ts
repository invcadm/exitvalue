import fs from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import { drizzle, type BetterSQLite3Database } from "drizzle-orm/better-sqlite3";
import * as schema from "./schema";

let sqlite: Database.Database | null = null;
let db: BetterSQLite3Database<typeof schema> | null = null;

const DDL = `
CREATE TABLE IF NOT EXISTS treasury_snapshots (
  id TEXT PRIMARY KEY,
  address TEXT,
  source TEXT NOT NULL DEFAULT 'live',
  fetched_at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS treasury_fetched_idx ON treasury_snapshots (fetched_at);

CREATE TABLE IF NOT EXISTS raw_responses (
  id TEXT PRIMARY KEY,
  endpoint TEXT NOT NULL,
  params TEXT,
  status INTEGER NOT NULL DEFAULT 200,
  body TEXT,
  fetched_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS raw_endpoint_idx ON raw_responses (endpoint, fetched_at);
CREATE INDEX IF NOT EXISTS raw_fetched_idx ON raw_responses (fetched_at);

CREATE TABLE IF NOT EXISTS risk_runs (
  id TEXT PRIMARY KEY,
  treasury_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS risk_treasury_idx ON risk_runs (treasury_id, created_at);

CREATE TABLE IF NOT EXISTS assumptions (
  id TEXT PRIMARY KEY,
  treasury_id TEXT NOT NULL,
  payload TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS decision_log (
  id TEXT PRIMARY KEY,
  treasury_id TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  signer TEXT NOT NULL,
  memo_hash TEXT NOT NULL,
  signature TEXT NOT NULL,
  verified INTEGER NOT NULL DEFAULT 0,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS decision_treasury_idx ON decision_log (treasury_id, created_at);
CREATE INDEX IF NOT EXISTS decision_created_idx ON decision_log (created_at);
-- Older databases had no uniqueness constraint. Keep the newest row per
-- (treasury, signature) before adding the index, otherwise startup fails.
DELETE FROM decision_log
WHERE rowid NOT IN (
  SELECT MAX(rowid) FROM decision_log GROUP BY treasury_id, signature
);
CREATE UNIQUE INDEX IF NOT EXISTS decision_sig_uq ON decision_log (treasury_id, signature);

CREATE TABLE IF NOT EXISTS jupiter_quotes (
  id TEXT PRIMARY KEY,
  input_mint TEXT NOT NULL,
  output_mint TEXT NOT NULL,
  amount TEXT NOT NULL,
  quoted_at INTEGER NOT NULL,
  payload TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS quotes_mints_idx ON jupiter_quotes (input_mint, output_mint, quoted_at);
CREATE INDEX IF NOT EXISTS quotes_quoted_idx ON jupiter_quotes (quoted_at);
`;

export function databasePath(): string {
  const configured = process.env.DATABASE_URL?.trim();
  if (!configured) return path.join(process.cwd(), "data", "exitvalue.db");
  if (configured === ":memory:") return configured;
  if (path.isAbsolute(configured)) return configured;
  return path.join(process.cwd(), configured);
}

export function getSqlite(): Database.Database {
  if (sqlite) return sqlite;
  const file = databasePath();
  if (file !== ":memory:") fs.mkdirSync(path.dirname(file), { recursive: true });
  const instance = new Database(file);
  instance.pragma("journal_mode = WAL");
  instance.pragma("busy_timeout = 5000");
  instance.exec(DDL);
  sqlite = instance;
  return instance;
}

export function getDb(): BetterSQLite3Database<typeof schema> {
  if (db) return db;
  db = drizzle(getSqlite(), { schema });
  return db;
}

export function closeDb(): void {
  if (sqlite) {
    sqlite.close();
    sqlite = null;
    db = null;
  }
}
