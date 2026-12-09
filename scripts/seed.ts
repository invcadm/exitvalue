import { getSqlite } from "../src/lib/db";
import { saveTreasurySnapshot } from "../src/lib/db/queries";
import { hydratePreset, listPresets } from "../src/lib/fixtures";

getSqlite().prepare("select 1").get();
for (const preset of listPresets()) {
  const treasury = hydratePreset(preset.id);
  if (!treasury) continue;
  saveTreasurySnapshot(treasury);
  console.log(`seeded ${preset.id}: ${treasury.holdings.length} holdings, $${Math.round(treasury.totalValueUsd).toLocaleString()} marked`);
}
console.log("Decision log and live-snapshot cache tables are ready.");
