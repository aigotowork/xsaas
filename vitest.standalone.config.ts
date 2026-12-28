import { defineConfig } from "vitest/config";
import { appAliases, resolveApplicationContext } from "./packages/tooling/src/application/context.mjs";
import { scaleE2ETimeout } from "./tests/e2e/environment.mjs";

const application = resolveApplicationContext();

export default defineConfig({
  resolve: { alias: appAliases(application).vite },
  test: {
    include: [`${application.appRoot}/tests/e2e/standalone-dev.case.ts`],
    globalSetup: ["tests/e2e/standalone/global-setup.ts"],
    hookTimeout: scaleE2ETimeout(180_000),
    testTimeout: scaleE2ETimeout(60_000),
    teardownTimeout: 10_000,
    fileParallelism: false,
    maxWorkers: 1,
    reporters: process.env.GITHUB_ACTIONS === "true" ? ["dot", "github-actions"] : ["verbose"],
  },
});
