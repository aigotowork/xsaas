import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { expect, test } from "vitest";

// Plain HTTP/MCP share domain modules and runtime helpers with framework hosts.
// Translations at this boundary require an explicit locale, independent of Next request scope.
const SCANNED_DIRS = ["modules", "runtime"];

const SRC_DIR = fileURLToPath(new URL("../..", import.meta.url));

function listSourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      return listSourceFiles(fullPath);
    }
    if (!/\.tsx?$/.test(entry.name)) {
      return [];
    }
    if (/\.(test|d)\.tsx?$/.test(entry.name)) {
      return [];
    }
    return [fullPath];
  });
}

test("shared services never import the request-scoped i18n API", () => {
  const offenders = SCANNED_DIRS.flatMap((dir) => listSourceFiles(path.join(SRC_DIR, dir)))
    .map((file) => ({ file, relative: path.relative(SRC_DIR, file) }))
    .filter(({ file }) => /from\s+["']@xsaas\/saas-vinext\/i18n\/server(?:\.ts)?["']/.test(readFileSync(file, "utf8")))
    .map(({ relative }) => relative);

  expect(offenders).toEqual([]);
});
