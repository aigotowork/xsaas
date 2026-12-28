import fs from "node:fs";
import path from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";

import { describe, expect, test } from "vitest";

import { INTEGRATION_OPTIMIZED_DEPENDENCIES } from "./integration-optimized-dependencies";
import { withModuleSpecifierReader } from "./module-specifiers";
import { sourceFiles } from "./source-files";

// An unlisted subpath of a pre-bundled package still passes every test, while the code under test
// holds two copies of the package. So fail on the import itself, before anything depends on it.

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const IMPORT_SCAN_TIMEOUT_MS = 15_000;
const APPLICATION_INTEGRATION_ROOT = path.join(application.appRoot, "tests/integration");
const SCANNED_PATHS = [application.hostRoot, application.configRoot, path.join(application.appRoot, "server"),
  path.join(ROOT, "packages/saas-server/src"), path.join(ROOT, "packages/saas-cloudflare/src"), path.join(ROOT, "tests/integration"),
  ...(fs.existsSync(APPLICATION_INTEGRATION_ROOT) ? [APPLICATION_INTEGRATION_ROOT] : [])];
// Co-located unit tests run in the unit suite, which never loads the pre-bundled copies.
const UNIT_TEST_FILE = /\.test\.tsx?$/;

describe("integration optimized dependencies", () => {
  test("list every subpath the code imports from a pre-bundled package", () => {
    const optimizedPackages = new Set(INTEGRATION_OPTIMIZED_DEPENDENCIES.map(packageName));
    const packageNames = [...optimizedPackages];
    const unlisted = new Set<string>();

    withModuleSpecifierReader({ runtimeOnly: true, read: (readSpecifiers) => {
      for (const file of sourceFiles({ roots: SCANNED_PATHS })) {
        if (UNIT_TEST_FILE.test(file) && !isIntegrationTest(file)) {
          continue;
        }
        const source = fs.readFileSync(file, "utf8");
        // Escaped module names still need AST decoding even when no package name appears literally.
        if (!source.includes("\\") && !packageNames.some((name) => source.includes(name))) {
          continue;
        }
        for (const specifier of readSpecifiers(file)) {
          if (
            optimizedPackages.has(packageName(specifier))
            && !INTEGRATION_OPTIMIZED_DEPENDENCIES.includes(specifier)
          ) {
            unlisted.add(`${specifier} (${path.relative(ROOT, file)})`);
          }
        }
      }
    } });

    expect([...unlisted]).toEqual([]);
  }, IMPORT_SCAN_TIMEOUT_MS);
});

function packageName(specifier: string): string {
  const segments = specifier.split("/");

  return specifier.startsWith("@") ? segments.slice(0, 2).join("/") : segments[0] ?? specifier;
}

function isIntegrationTest(file: string): boolean {
  return /(?:^|\/)tests\/integration\//.test(file.split(path.sep).join("/"));
}
