// Writes reference-data SQL generated from @dbn/core.
//
//   pnpm --filter @dbn/db gen:reference            create a new sync migration
//   pnpm --filter @dbn/db gen:reference --initial  rewrite the two initial files
//                                                  (only before the first deploy)
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { MIGRATIONS_DIR } from "../src/index";
import { renderAccessReferenceSql, renderCatalogReferenceSql } from "../src/reference";

const initial = process.argv.includes("--initial");

if (initial) {
  writeFileSync(
    join(MIGRATIONS_DIR, "20261211000150_reference_access.sql"),
    renderAccessReferenceSql(),
  );
  writeFileSync(
    join(MIGRATIONS_DIR, "20261211000900_reference_catalog.sql"),
    renderCatalogReferenceSql(),
  );
  console.info("Rewrote the initial reference migrations.");
} else {
  const stamp = new Date().toISOString().replace(/[-:T]/g, "").slice(0, 14);
  const file = join(MIGRATIONS_DIR, `${stamp}_sync_reference_data.sql`);
  writeFileSync(file, `${renderAccessReferenceSql()}\n${renderCatalogReferenceSql()}`);
  console.info(`Wrote ${file}`);
}
