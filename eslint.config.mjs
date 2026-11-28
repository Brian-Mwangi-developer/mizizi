import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // The SMS/background server is its own package with its own tooling. Next.js must never touch it.
    "src/server/**",
  ]),
  {
    rules: {
      "no-restricted-imports": ["error", { patterns: [{ group: ["@/server", "@/server/*", "**/server/src/*", "**/src/server/*"], message: "src/server is a separate Node service. The web app talks to it only through the sms_outbox table." }] }],
    },
  },
]);

export default eslintConfig;
