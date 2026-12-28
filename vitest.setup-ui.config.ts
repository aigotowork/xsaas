import { defineConfig } from "vitest/config";
import { relative } from "node:path";
import { appAliases, resolveApplicationContext } from "./packages/tooling/src/application/context.mjs";

const application = resolveApplicationContext();
const testRoot = relative(application.repoRoot, application.appRoot).replaceAll("\\", "/");

export default defineConfig({
  resolve: { alias: appAliases(application).vite },
  test: {
    name: "setup-ui",
    env: { NODE_ENV: "production" },
    include: [`${testRoot}/tests/setup-ui/**/*.test.ts`],
    hookTimeout: 120_000,
    testTimeout: 30_000,
    fileParallelism: false,
    reporters: process.env.GITHUB_ACTIONS === "true" ? ["dot", "github-actions"] : ["verbose"],
  },
});
