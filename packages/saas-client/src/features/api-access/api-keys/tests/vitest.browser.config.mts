/** @aiPurpose Exercise shared browser runtime and credential workflows against the selected application. */
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { playwright } from "@vitest/browser-playwright";
import tailwindcss from "@tailwindcss/vite";
import { appAliases, resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";

const context = resolveApplicationContext({ root: fileURLToPath(new URL("../../../../../../../", import.meta.url)) });

export default defineConfig({
  root: context.repoRoot,
  plugins: [tailwindcss()],
  define: { "process.env": "{}" },
  resolve: { alias: appAliases(context).vite, dedupe: ["react", "react-dom"] },
  test: {
    include: ["packages/saas-client/src/features/api-access/api-keys/tests/*.browser.tsx", "packages/saas-client/src/runtime/*.browser.tsx"],
    testTimeout: 15_000,
    browser: {
      enabled: true,
      headless: true,
      screenshotDirectory: `${context.cacheRoot}/browser/screenshots`,
      provider: playwright({ contextOptions: { reducedMotion: "reduce" } }),
      instances: [
        { browser: "chromium", name: "desktop", viewport: { width: 1440, height: 1000 } },
        { browser: "chromium", name: "mobile", viewport: { width: 390, height: 844 } },
      ],
    },
  },
});
