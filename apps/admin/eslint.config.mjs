import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import { baseConfig } from "../../eslint.config.mjs";

// Next.js rules (Next, React, React Hooks, import and jsx-a11y, from
// eslint-config-next) with the repo's shared base on top.
//
// Order matters: the base comes last so that its parser (typescript-eslint, for
// every file) and its stricter TypeScript rules win over the defaults that
// eslint-config-next sets. `eslint-config-next/typescript` is left out on
// purpose, because the base already applies typescript-eslint's recommended set.
export default defineConfig([
  ...nextVitals,
  ...baseConfig,
  {
    settings: {
      // Tells @next/eslint-plugin-next where the app is inside the monorepo.
      next: { rootDir: import.meta.dirname },
    },
  },
  globalIgnores([".next/**", "next-env.d.ts"]),
]);
