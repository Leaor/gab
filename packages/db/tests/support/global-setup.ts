import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";
import { buildMigratedDatabase, dropDatabase } from "../../src/index";

export const TEMPLATE_DB = "dbn_test_template";

const here = dirname(fileURLToPath(import.meta.url));

/**
 * Builds one fully migrated template database with the test fixtures loaded.
 * Each test file clones it, so files are isolated from each other and fast.
 */
export default async function setup(): Promise<() => Promise<void>> {
  let url: string;
  try {
    url = await buildMigratedDatabase(TEMPLATE_DB);
  } catch (error) {
    const detail = error instanceof Error ? error.message : String(error);
    throw new Error(
      `Could not prepare the test database: ${detail}\n` +
        "Start a local server with `pnpm db:local:start` or set TEST_DATABASE_URL.",
      { cause: error },
    );
  }

  const client = new pg.Client({ connectionString: url });
  await client.connect();
  try {
    await client.query(readFileSync(join(here, "fixtures.sql"), "utf8"));
    await client.query("select test_fixtures.seed_world()");
  } finally {
    await client.end();
  }

  return async () => {
    await dropDatabase(TEMPLATE_DB);
  };
}
