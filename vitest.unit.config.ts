import { availableParallelism } from "node:os";
import { defineConfig } from "vitest/config";
import { appAliases } from "./packages/tooling/src/application/context.mjs";
import { applicationTestPaths, checkApplication } from "./scripts/checks/application.mjs";
import { rejectNextRuntimeInternals, vinextTestAliases } from "./tests/vinext-test-runtime.ts";
import { CACHE_ENV, UNIT_WORKERS, WORKER_ENV } from "./scripts/checks/environments/system.mjs";

const application = checkApplication();
const paths = applicationTestPaths({ application });
const maxWorkers = Math.min(UNIT_WORKERS, availableParallelism(), Math.max(1, Number(process.env[WORKER_ENV]) || UNIT_WORKERS));

export default defineConfig({
  cacheDir: process.env[CACHE_ENV],
  define: { __MARKDOWN_BUILD_ID__: JSON.stringify("test-build-id") },
  plugins: [rejectNextRuntimeInternals()],
  resolve: {
    alias: [
      { find: "virtual:api-openapi-document", replacement: paths.fixture("api-openapi-document.ts") },
      { find: "cloudflare:workers", replacement: paths.fixture("cloudflare-workers.ts") },
      ...Object.entries({ ...vinextTestAliases, "next/navigation.js": vinextTestAliases["next/navigation"] }).map(([find, replacement]) => ({ find, replacement })),
      ...appAliases(application).vite,
    ],
  },
  test: {
    environment: "node",
    server: { deps: { inline: ["nuqs"] } },
    pool: "threads",
    maxWorkers,
    include: paths.unit,
    exclude: paths.unitExclude,
    reporters: process.env.GITHUB_ACTIONS === "true" ? ["dot", "github-actions"] : ["default"],
  },
});
