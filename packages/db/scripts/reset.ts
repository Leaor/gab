// Rebuilds the local development database from the migrations.
//   pnpm db:local:start && pnpm db:local:reset
import { buildMigratedDatabase, listMigrations } from "../src/index";

const name = process.argv[2] ?? "dbn_dev";
const url = await buildMigratedDatabase(name);
console.info(`Applied ${listMigrations().length} migration(s) to ${url}`);
