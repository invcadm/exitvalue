import { closeDb, databasePath, getSqlite } from "../src/lib/db";

const path = databasePath();
getSqlite()
  .prepare("select 1 as ok")
  .get();
console.log(`SQLite ready: ${path}`);
console.log("Tables: treasury_snapshots, raw_responses, risk_runs, assumptions, decision_log, jupiter_quotes");
closeDb();
