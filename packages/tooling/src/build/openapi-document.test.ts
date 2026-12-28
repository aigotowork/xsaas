import fs from "node:fs";
import path from "node:path";
import { resolveApplicationContext, resolveSourceSpecifier } from "../application/context.mjs";

import { describe, expect, test } from "vitest";

import { withModuleSpecifierReader } from "./module-specifiers";
import { isDocumentSource } from "./openapi-document";

// A dependency the watcher misses leaves `pnpm dev` serving a stale openapi.json, docs page, and
// MCP tool surface until restart. So walk the generator's real import graph and fail on anything
// the matcher does not cover — including dependencies added long after this was written.

const application = resolveApplicationContext();
const ROOT = application.repoRoot;
const GENERATOR = "packages/tooling/src/codegen/generate-openapi.mjs";
/** Order matters: a bare directory must resolve to its index, not to a sibling file. */
const RESOLUTION_SUFFIXES = ["", ".ts", ".tsx", ".mjs", ".js", ".json", "/index.ts", "/index.tsx"];

/** The modules the generator loads by path; a new one is picked up without touching this test. */
function generatorEntryPoints(): string[] {
  const source = fs.readFileSync(path.join(ROOT, GENERATOR), "utf8");

  return [...source.matchAll(/ssrLoadModule\(\s*["']([^"']+)["']/g)].map(([, id]) =>
    resolveSourceSpecifier({ specifier: id, context: application }) ?? path.join(ROOT, id),
  );
}

/** Mirrors the generator's selected source projections; bare specifiers are packages and cannot be watched. */
function resolveImport({
  specifier,
  importer,
}: {
  specifier: string;
  importer: string;
}): string | null {
  let target: string;

  if (specifier.startsWith("@xsaas/")) {
    const projected = resolveSourceSpecifier({ specifier, context: application });
    if (!projected) {
      return null;
    }
    target = projected;
  } else if (specifier.startsWith(".")) {
    target = path.resolve(path.dirname(importer), specifier);
  } else {
    return null;
  }

  for (const suffix of RESOLUTION_SUFFIXES) {
    const candidate = `${target}${suffix}`;
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }

  return null;
}

// Static over-approximation of what the generator evaluates: dynamic imports and type-only imports
// come along too, which only makes the assertion stricter.
function documentImportGraph(): string[] {
  const seen = new Set<string>();
  const queue = generatorEntryPoints();

  withModuleSpecifierReader((readSpecifiers) => {
    while (queue.length > 0) {
      const file = queue.pop();
      if (!file || seen.has(file)) {
        continue;
      }

      seen.add(file);
      if (file.endsWith(".json")) {
        continue;
      }

      for (const specifier of readSpecifiers(file)) {
        const resolved = resolveImport({ specifier, importer: file });
        if (resolved) {
          queue.push(resolved);
        }
      }
    }
  });

  return [...seen].map((file) => path.relative(ROOT, file)).sort();
}

describe("openapi document invalidation", () => {
  const graph = documentImportGraph();

  test("walks a real graph rather than passing vacuously", () => {
    expect(graph.length).toBeGreaterThan(20);
    expect(graph).toContain(path.relative(ROOT, path.join(application.configRoot, "constants.ts")));
    expect(graph.some((file) => file.startsWith("packages/saas-server/src/") && file.includes("/schema"))).toBe(true);
  });

  test("watches every source the generated document depends on", () => {
    expect(graph.filter((file) => !isDocumentSource(file))).toEqual([]);
  });

  test("leaves files outside the dependency set alone", () => {
    expect(isDocumentSource("packages/ui/src/components/actions/button.tsx")).toBe(false);
    expect(isDocumentSource("README.md")).toBe(false);
  });
});
