import { resolveApplicationContext } from "../application/context.mjs";
import { applicationEnvironment } from "../application/launcher.mjs";
import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";
import type { Plugin } from "vite";

// Serves the OpenAPI document as a virtual module built during the build, so no isolate ever runs
// the Zod -> JSON Schema conversion at runtime. Regeneration needs no trigger of its own: any
// build, dev server, or test run that imports the module generates it once for that process.
//
// The module exports the document as a *string*, not an object literal: the public route answers
// with those bytes verbatim, and only readers that walk the document pay a parse.

// Kept in sync by hand with the declarations in `virtual-modules.d.ts` — a virtual id has no module
// to import the constant from.
//
// Two modules, one generator run. The generator evaluates the whole service layer in its own Vite
// server, so producing the internal document in a second spawn would double the cost of every build
// and every dev-server invalidation for a document that is derived from the same module graph.
const MODULE_IDS = {
  "virtual:api-openapi-document": "public",
  "virtual:admin-openapi-document": "admin",
} as const;

type DocumentHalf = (typeof MODULE_IDS)[keyof typeof MODULE_IDS];

const RESOLVED_PREFIX = "\0";

function resolvedId(moduleId: string): string {
  return `${RESOLVED_PREFIX}${moduleId}`;
}

function halfForResolvedId(id: string): DocumentHalf | null {
  if (!id.startsWith(RESOLVED_PREFIX)) {
    return null;
  }

  return MODULE_IDS[id.slice(RESOLVED_PREFIX.length) as keyof typeof MODULE_IDS] ?? null;
}
const GENERATOR = "packages/tooling/src/codegen/generate-openapi.mjs";
// Project-relative sources that can change the document, so a dev server regenerates instead of
// serving a stale one. Much wider than `src/api/`: the generator evaluates the whole API app, so
// routes drag in feature schemas, service code, i18n, and the constants the info block reads.
// The graph test below checks newly introduced domain and configuration dependencies.
const DOCUMENT_SOURCES =
  /^(?:packages\/(?:saas-server|saas-cloudflare|saas-vinext|i18n)\/src\/|apps\/[^/]+\/(?:(?:server|config|catalog|catalog-bindings|messages|db)\/|generated\/i18n\/))/;
const DOCUMENT_IDENTITIES = /^(?:(?:packages|apps)\/[^/]+\/)?package\.json$/;
// Import-free UI values are part of shared schemas; unrelated component edits do not invalidate docs.
const DOCUMENT_UI_LEAVES = new Set([
  "packages/ui/src/editor/nodes/alert-block/alert-block-name.ts",
  "packages/ui/src/lib/icon-id-namespace.ts",
]);
/** The document is small and generation is ~1s; anything slower means the generator is stuck. */
const GENERATE_TIMEOUT_MS = 60_000;
const MAX_DOCUMENT_BYTES = 32 * 1024 * 1024;

const run = promisify(execFile);

/**
 * Whether editing this file can change the document. Kept in step with the generator's real import
 * graph by `openapi-document.test.ts`, which walks it and fails on anything not covered.
 */
export function isDocumentSource(projectRelativePath: string): boolean {
  const file = projectRelativePath.split(path.sep).join("/");
  return DOCUMENT_SOURCES.test(file) || DOCUMENT_IDENTITIES.test(file) || DOCUMENT_UI_LEAVES.has(file);
}

/** The generator's stdout envelope, split into the JSON text each virtual module exports. */
type DocumentTexts = Record<DocumentHalf, string>;

export function openApiDocument({ cmsEnabled = true }: { cmsEnabled?: boolean } = {}): Plugin {
  const application = resolveApplicationContext();
  let documents: Promise<DocumentTexts> | null = null;

  return {
    name: "api-openapi-document",
    configureServer(server) {
      server.watcher.on("change", (file) => {
        if (!isDocumentSource(path.relative(application.repoRoot, file))) {
          return;
        }

        documents = null;
        for (const environment of Object.values(server.environments)) {
          for (const moduleId of Object.keys(MODULE_IDS)) {
            const documentModule = environment.moduleGraph.getModuleById(resolvedId(moduleId));
            if (documentModule) {
              environment.moduleGraph.invalidateModule(documentModule);
            }
          }
        }
      });
    },
    resolveId(id) {
      return id in MODULE_IDS ? resolvedId(id) : null;
    },
    async load(id) {
      const half = halfForResolvedId(id);
      if (!half) {
        return null;
      }

      // The generator spawns its own Vite server, so it runs out-of-process: doing it inline would
      // nest a module graph inside this one and inherit these plugins, including this one.
      documents ??= run(process.execPath, [GENERATOR], {
        cwd: application.repoRoot,
        env: applicationEnvironment({ context: application, env: { ...process.env, FEATURE_CMS_ENABLED: String(cmsEnabled) } }),
        maxBuffer: MAX_DOCUMENT_BYTES,
        timeout: GENERATE_TIMEOUT_MS,
      }).then(({ stdout }) => {
        const envelope = JSON.parse(stdout) as Record<DocumentHalf, unknown>;

        // Re-serialized per half rather than sliced out of `stdout`: each module exports the exact
        // bytes its route answers with, and `JSON.stringify` is what makes those bytes canonical.
        return {
          public: JSON.stringify(envelope.public),
          admin: JSON.stringify(envelope.admin),
        };
      });

      return `export default ${JSON.stringify((await documents)[half])};`;
    },
  };
}
