import { globSync } from "node:fs";
import { join, matchesGlob, relative, sep } from "node:path";
import { resolveApplicationContext } from "../../packages/tooling/src/application/context.mjs";
import { integrationTestFiles } from "../../packages/tooling/src/utils/integration-shards.mjs";

// These native Node suites own host indexing/resolution, independent of Vitest registration.
const NATIVE_UNIT_PATTERNS = ["tools/storybook/*.test.mjs"];

/** Resolve the same explicit target as generation and native application commands. */
export function checkApplication(options = {}) {
  return resolveApplicationContext(options);
}

/** Keep discovery rooted in the repository while product tests belong to the selected app. */
export function applicationTestPaths({ application }) {
  const app = relative(application.repoRoot, application.appRoot).split(sep).join("/");
  return {
    unit: [
      "packages/*/src/**/*.test.{ts,tsx,mjs,mts}",
      "packages/cli-runtime/**/*.test.mjs",
      "tools/**/*.test.{ts,tsx,mjs,mts}",
      "scripts/**/*.test.{ts,tsx,mjs,mts}",
      "tests/unit/**/*.test.{ts,tsx,mjs,mts}",
      `${app}/**/*.test.{ts,tsx,mjs,mts}`,
    ],
    unitExclude: [
      "**/node_modules/**", "**/dist/**", "**/.wrangler/**", "**/.build/**", "**/.cache/**", "**/*.browser.test.*",
      "**/tests/e2e/**", "**/tests/integration/**", "**/tests/setup-ui/**",
      ...NATIVE_UNIT_PATTERNS,
    ],
    unitNative: NATIVE_UNIT_PATTERNS,
    integration: integrationTestFiles({ context: application }),
    e2e: [`${app}/tests/e2e/**/*.test.ts`],
    setup: join(application.repoRoot, "tests/e2e/global-setup.ts"),
    fixture: (name) => join(application.repoRoot, "tests/fixtures", name),
  };
}

/** Identify the native runner from its source owner rather than executing a suite under Vitest. */
export function isNativeUnitTest(filename) {
  const source = filename.replaceAll("\\", "/").replace(/^\.\//, "");
  return NATIVE_UNIT_PATTERNS.some((pattern) => matchesGlob(source, pattern));
}

/** Native unit discovery fails closed; Node must never fall back to scanning the working directory. */
export function nativeUnitFiles({ application }) {
  const files = globSync(NATIVE_UNIT_PATTERNS, { cwd: application.repoRoot }).map((file) => file.split(sep).join("/")).sort();
  if (files.length === 0) {
    throw new Error("No native unit tests discovered; expected Storybook host regressions.");
  }
  return files;
}
