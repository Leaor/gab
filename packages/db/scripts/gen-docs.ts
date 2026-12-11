// Rewrites the generated section of AUTOMATIONS.md from the registry in @dbn/core.
//
//   pnpm --filter @dbn/db run gen:docs
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { renderAutomationReference, replaceGeneratedSection } from "../src/automation-doc";
import { REPO_ROOT } from "../src/index";

const file = join(REPO_ROOT, "AUTOMATIONS.md");
writeFileSync(
  file,
  replaceGeneratedSection(readFileSync(file, "utf8"), renderAutomationReference()),
);
console.info(`Updated ${file}`);
