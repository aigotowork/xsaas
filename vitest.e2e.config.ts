/** @aiPurpose Configure selected application journeys over the native production Worker lifecycle. */
import { defineConfig } from "vitest/config";
import { appAliases } from "./packages/tooling/src/application/context.mjs";
import { applicationTestPaths, checkApplication } from "./scripts/checks/application.mjs";
import { importNativePackage } from "./scripts/checks/native-import.mjs";
import { getE2EMaxWorkers, getE2ERuntimeEnv, scaleE2ETimeout } from "./tests/e2e/environment.mjs";
import { rejectNextRuntimeInternals, vinextTestAliases } from "./tests/vinext-test-runtime.ts";

const { readSiteBuildConfig }: typeof import("@xsaas/tooling/build/site-build-config.ts") = await importNativePackage({ specifier: "@xsaas/tooling/build/site-build-config.ts" });

const application = checkApplication();
const paths = applicationTestPaths({ application });
const siteBuildConfig = readSiteBuildConfig({ mode: "production", context: application });

/** @aiPurpose Preserve real selected host fixtures, browser budgets and complete journey discovery.
 * @aiUsage Load through the application launcher so native tooling resolves selected product inputs.
 */
export default defineConfig({
  define: {
    __CMS_ENABLED__: JSON.stringify(siteBuildConfig.cmsEnabled),
    __SEO_INDEXING_ENABLED__: JSON.stringify(siteBuildConfig.seoIndexingEnabled),
  },
  plugins: [rejectNextRuntimeInternals()],
  resolve: {
    alias: [
      ...Object.entries(vinextTestAliases).map(([find, replacement]) => ({ find, replacement })),
      ...appAliases(application).vite,
    ],
  },
  test: {
    env: getE2ERuntimeEnv(),
    globalSetup: [paths.setup],
    include: paths.e2e,
    hookTimeout: 180_000,
    testTimeout: scaleE2ETimeout(30_000),
    teardownTimeout: 10_000,
    fileParallelism: true,
    maxWorkers: getE2EMaxWorkers(),
    reporters: process.env.GITHUB_ACTIONS === "true" ? ["dot", "github-actions"] : ["verbose"],
  },
});
