import { createHash } from "node:crypto";
import { lstatSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { isDeepStrictEqual } from "node:util";

import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";

const CANDIDATE_VERSION = 1;
const CONFIG_IDENTITY_FIELDS = [
  "name", "account_id", "compatibility_date", "compatibility_flags", "workers_dev", "preview_urls",
  "routes", "triggers", "vars", "assets", "kv_namespaces", "r2_buckets", "migrations", "durable_objects",
  "workflows", "images", "ai", "cache", "send_email", "services", "placement", "observability",
  "upload_source_maps",
];
const EMPTY_ARRAY_FIELDS = new Set(["kv_namespaces", "r2_buckets", "migrations", "workflows", "send_email", "services"]);

/** Seal only an already built candidate; this never builds, deploys or applies SQL. */
export function createReleaseCandidate({ context, commit, siteUrl, publicSiteUrl, buildInputs = {} }) {
  if (!commit || typeof commit !== "string") {
    throw new Error("A source commit is required for a release candidate.");
  }
  if (!siteUrl || publicSiteUrl !== siteUrl) {
    throw new Error("Candidate build NEXT_PUBLIC_SITE_URL must equal the selected release site URL.");
  }
  if (buildInputs.NEXT_PUBLIC_SITE_URL !== siteUrl) {
    throw new Error("Candidate build inputs must carry the selected release site URL.");
  }
  const pointerPath = path.join(context.hostRoot, ".wrangler/deploy/config.json");
  const pointer = JSON.parse(readFileSync(pointerPath, "utf8"));
  const builtPath = path.join(context.hostOutputRoot, "server/wrangler.json");
  if (path.resolve(path.dirname(pointerPath), pointer.configPath) !== builtPath || pointer.auxiliaryWorkers?.length) {
    throw new Error("Deployment pointer does not select the application's single built Worker.");
  }
  const built = JSON.parse(readFileSync(builtPath, "utf8"));
  assertBuiltConfiguration({ context, built });
  return {
    version: CANDIDATE_VERSION,
    app: context.id,
    commit,
    siteUrl,
    buildInputs,
    declaration: digest(readFileSync(path.join(context.appRoot, "release.json"))),
    sourceConfig: digest(readFileSync(context.wranglerConfigPath)),
    history: digestTree(context.migrationRoot),
    worker: digestTree(path.join(context.hostOutputRoot, "server")),
    assets: digestTree(path.join(context.hostOutputRoot, "client")),
    pointer: digest(readFileSync(pointerPath)),
  };
}

/** Recompute content after transport, using the same checkout/history and expected app/commit. */
export function verifyReleaseCandidate({ context, candidate, commit, siteUrl, publicSiteUrl, buildInputs = {} }) {
  if (candidate.app !== context.id || candidate.commit !== commit || candidate.version !== CANDIDATE_VERSION) {
    throw new Error("Release candidate application, source commit or format does not match the requested release.");
  }
  const actual = createReleaseCandidate({ context, commit, siteUrl, publicSiteUrl, buildInputs });
  if (!isDeepStrictEqual(candidate, actual)) {
    throw new Error("Release candidate content, configuration, history or build origin changed; rebuild and accept a new candidate.");
  }
  return actual;
}

function assertBuiltConfiguration({ context, built }) {
  const source = parseWranglerConfig({ context });
  const sourceBase = path.dirname(context.wranglerConfigPath);
  const builtBase = path.join(context.hostOutputRoot, "server");
  if (built.no_bundle !== true || built.build?.command || built.containers?.length) {
    throw new Error("Release requires native no_bundle output without build commands or containers.");
  }
  for (const field of CONFIG_IDENTITY_FIELDS) {
    const sourceValue = normalizeConfigField({ field, value: source[field], base: sourceBase });
    const builtValue = normalizeConfigField({ field, value: built[field], base: builtBase });
    if (!isDeepStrictEqual(sourceValue, builtValue)) {
      throw new Error(`Built Worker ${field} differs from selected Wrangler configuration.`);
    }
  }
  if (!isDeepStrictEqual(databaseIdentity({ entries: source.d1_databases, base: sourceBase }), databaseIdentity({ entries: built.d1_databases, base: builtBase }))
    || !isDeepStrictEqual(source.queues ?? { producers: [], consumers: [] }, built.queues ?? { producers: [], consumers: [] })) {
    throw new Error("Built Worker database or queue resources differ from selected configuration.");
  }
  const server = path.join(context.hostOutputRoot, "server");
  const client = path.join(context.hostOutputRoot, "client");
  if (!built.main || path.resolve(server, built.main) !== path.join(server, "index.js")
    || path.resolve(server, built.assets?.directory ?? "") !== client) {
    throw new Error("Built Worker entry or assets escape the selected native output.");
  }
}

function normalizeConfigField({ field, value, base }) {
  if (EMPTY_ARRAY_FIELDS.has(field)) {
    return value ?? [];
  }
  if (field === "triggers") {
    return value ?? {};
  }
  if (field === "durable_objects") {
    return value ?? { bindings: [] };
  }
  if (field === "upload_source_maps") {
    return value ?? true;
  }
  if (field === "assets") {
    return value === undefined ? undefined : {
      ...value,
      ...(typeof value.directory === "string" ? { directory: path.resolve(base, value.directory) } : {}),
    };
  }
  return value;
}

function databaseIdentity({ entries = [], base }) {
  return entries.map((entry) => ({
    ...entry,
    migrations_dir: path.resolve(base, entry.migrations_dir ?? "migrations"),
    migrations_pattern: path.resolve(base, entry.migrations_pattern ?? `${entry.migrations_dir ?? "migrations"}/*.sql`),
  }));
}

function digestTree(directory) {
  if (realpathSync(directory) !== directory) {
    throw new Error("Release inputs must not use symlink directories.");
  }
  const hash = createHash("sha256");
  let files = 0;
  function visit(root) {
    for (const entry of readdirSync(root, { withFileTypes: true }).sort((left, right) => left.name.localeCompare(right.name))) {
      const filename = path.join(root, entry.name);
      const stat = lstatSync(filename);
      if (stat.isSymbolicLink() || !stat.isDirectory() && !stat.isFile()) {
        throw new Error("Release inputs must contain only regular files and directories.");
      }
      if (stat.isDirectory()) {
        visit(filename);
      } else {
        files += 1;
        hash.update(`${path.relative(directory, filename).split(path.sep).join("/")}\0${stat.size}\0`);
        hash.update(readFileSync(filename));
      }
    }
  }
  visit(directory);
  if (files === 0) {
    throw new Error(`Release input is empty: ${directory}`);
  }
  return hash.digest("hex");
}

function digest(value) {
  return createHash("sha256").update(value).digest("hex");
}
