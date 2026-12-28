import { resolveApplicationContext, appAliases } from "../application/context.mjs";
// Generates both OpenAPI documents from pure oRPC contracts; service handlers are never loaded.
import path from "node:path";
import { mkdir, writeFile } from "node:fs/promises";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";

import { createServer } from "vite";
import { readSiteBuildConfig } from "../build/site-build-config.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
const { values } = parseArgs({ options: { write: { type: "boolean", default: false } } });
const application = resolveApplicationContext();
const root = application.repoRoot;
const openApiViteCacheDir = path.join(application.cacheRoot, "openapi", String(process.pid));

/**
 * Fails the build if anything internal reached the published document. Cheap and total: the whole
 * document is serialized once and searched for each admin scope name and for the admin base path,
 * so a leak through any key — a path, a `security` requirement, a scope map, a description, an
 * example — is caught, not just the shapes this check knows to look at.
 */
function assertPublicDocumentIsClean({ document, adminScopeNames, adminBasePath }) {
  const serialized = JSON.stringify(document);
  const leaked = [...adminScopeNames, adminBasePath].filter((needle) => serialized.includes(needle));

  if (leaked.length > 0) {
    throw new Error(
      `The published OpenAPI document contains internal identifiers: ${leaked.join(", ")}. ` +
        "An admin route must be mounted on `adminApiApp` (src/api/admin/index.ts) with " +
        "`adminOperation`, and an admin scope must stay in `ADMIN_SCOPES`, never `API_SCOPES`.",
    );
  }
}

async function generate() {
  const { cmsEnabled } = readSiteBuildConfig({ mode: process.env.NODE_ENV === "production" ? "production" : "development", context: application });
  const server = await createServer({
    root,
    cacheDir: openApiViteCacheDir,
    configFile: false,
    logLevel: "error",
    // One-shot contract compilation needs neither a repository watcher nor a dev socket.
    server: { middlewareMode: true, watch: null, ws: false },
    define: { __CMS_ENABLED__: JSON.stringify(cmsEnabled) },
    resolve: {
      alias: [
        ...appAliases(application).vite,
        { find: "cloudflare:workers", replacement: path.join(here, "../utils/workers-runtime-stub.mjs") },
        { find: /^server-only$/, replacement: path.join(here, "../utils/noop-module.mjs") },
      ],
    },
  });

  try {
    const [
      { generateApiDocuments },
      { ADMIN_SCOPE_NAMES },
      { ADMIN_API_BASE_PATH },
      { deriveMcpTools },
    ] = await Promise.all([
      server.ssrLoadModule("@xsaas/saas-server/contracts/openapi.ts"),
      server.ssrLoadModule("@xsaas/saas-server/runtime/operation/admin-scopes.ts"),
      server.ssrLoadModule("@xsaas/app/config/constants.ts"),
      server.ssrLoadModule("@xsaas/saas-server/runtime/mcp/derive-tools.ts"),
    ]);
    const { publicContract, adminContract } = await server.ssrLoadModule("@xsaas/app/server/contracts.ts");
    const { public: publicDocument, admin: adminDocument } = await generateApiDocuments({ publicContract, adminContract });

    assertPublicDocumentIsClean({
      document: publicDocument,
      adminScopeNames: ADMIN_SCOPE_NAMES,
      adminBasePath: ADMIN_API_BASE_PATH,
    });

    // Derivation is the one step that can reject a document this generator happily produced (two
    // arguments flattened onto one name), so run and discard it here: a collision fails the build
    // rather than every agent calling the tool. Both surfaces derive tools, so both are checked.
    deriveMcpTools({ document: publicDocument });
    deriveMcpTools({ document: adminDocument });

    return { public: publicDocument, admin: adminDocument };
  } finally {
    await server.close();
  }
}

try {
  const documents = await generate();
  if (values.write) {
    const directory = path.join(application.generatedRoot, "openapi");
    await mkdir(directory, { recursive: true });
    for (const [surface, document] of Object.entries(documents)) {
      await writeFile(path.join(directory, `${surface}.json`), `${JSON.stringify(document, null, 2)}\n`);
    }
    process.stderr.write(`Generated ${application.id} OpenAPI documents.\n`);
  }
  process.stdout.write(JSON.stringify(documents));
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
