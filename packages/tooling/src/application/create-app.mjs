import { randomUUID } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { applyEdits, modify, parse, printParseErrorCode } from "jsonc-parser";

import { discoverApplications } from "./context.mjs";

const WORKSPACE_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const APPLICATION_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const DEFAULT_PORT_FLOOR = 4400;
const PORT_STEP = 10;
const MAX_PORT = 65535;
const SURFACE_PACKAGES = ["host", "client", "admin", "server"];
const EXCLUDED_DIRS = new Set([".build", ".cache", "node_modules", ".wrangler", "generated"]);
const EXCLUDED_CLIENT_SUBDIRS = new Set(["sdk", "cli", "admin-sdk", "admin-cli"]);
const JSONC_FORMAT_OPTIONS = { insertSpaces: true, tabSize: 2, eol: "\n" };
const TEMPLATE_WRANGLER_STRIPPED_KEYS = ["account_id", "routes", "send_email", "migrations"];
const TEMPLATE_DEPLOYMENT_VARS = new Set([
  "CLOUDFLARE_ACCOUNT_ID",
  "CLOUDFLARE_ZONE_ID",
  "CLOUDFLARE_QUEUE_IDS",
  "GOOGLE_CLIENT_ID",
  "EMAIL_FROM",
  "EMAIL_FROM_NAME",
  "EMAIL_REPLY_TO",
  "STRIPE_PORTAL_CONFIG_ID",
]);
const TEMPLATE_DEPLOYMENT_VAR_PREFIXES = ["STRIPE_PRICE_"];

/** Scaffold a new application under apps/<id> from an existing template application. */
export function createApplication({
  id,
  from = "example",
  projectName,
  displayName,
  portsBase,
  dryRun = false,
  root = WORKSPACE_ROOT,
} = {}) {
  if (typeof id !== "string" || !APPLICATION_ID.test(id)) {
    throw new Error(`Invalid application id "${String(id ?? "")}". Expected lowercase kebab-case matching ${APPLICATION_ID}.`);
  }
  if (typeof from !== "string" || !APPLICATION_ID.test(from)) {
    throw new Error(`Invalid template application id "${String(from ?? "")}".`);
  }

  const repoRoot = realpathSync(root);
  const existingApps = discoverApplications({ root: repoRoot });
  const sourceApp = existingApps.find((entry) => entry.id === from);
  if (!sourceApp) {
    const available = existingApps.map((entry) => entry.id).join(", ") || "(none)";
    throw new Error(`Unknown template application "${from}". Available applications: ${available}.`);
  }

  const appRoot = path.join(repoRoot, "apps", id);
  if (existsSync(appRoot)) {
    throw new Error(`Application "${id}" already exists at ${appRoot}.`);
  }

  const ports = allocatePorts({ existingApps, portsBase });
  const resolvedProjectName = projectName ?? id;
  const resolvedDisplayName = displayName ?? titleCase(id);
  const copiedFiles = collectTemplateFiles({ sourceRoot: sourceApp.appRoot });

  if (!dryRun) {
    copyTemplateFiles({ sourceRoot: sourceApp.appRoot, targetRoot: appRoot, files: copiedFiles });
    rewriteRootManifest({ appRoot, id, from, projectName: resolvedProjectName, ports });
    rewriteSurfaceManifests({ appRoot, id });
    rewriteWranglerConfig({ appRoot, id });
    rewriteConstantsConfig({ appRoot, id, displayName: resolvedDisplayName });
    rewriteClientConfig({ appRoot, id, displayName: resolvedDisplayName });
    appendTsconfigReference({ repoRoot, id });
  }

  return {
    id,
    from,
    appRoot,
    projectName: resolvedProjectName,
    ports,
    copiedFiles,
    dryRun,
    nextSteps: [
      "pnpm install",
      `pnpm app --app ${id} config:generate`,
      `pnpm app --app ${id} generate`,
      `pnpm app --app ${id} cf-typegen`,
      `pnpm app --app ${id} db:migrate:dev`,
      `pnpm app --app ${id} dev`,
    ],
  };
}

/** Parse CLI arguments after `create` into options for createApplication. */
export function parseCreateArgs(argv) {
  let id;
  let from;
  let displayName;
  let projectName;
  let portsBase;
  let dryRun = false;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--dry-run") {
      dryRun = true;
      continue;
    }
    if (token.startsWith("--")) {
      const [flag, inlineValue] = splitFlagToken(token);
      const value = inlineValue ?? argv[++index];
      if (value === undefined || value.startsWith("--")) {
        throw new Error(`Missing value for flag ${flag}.`);
      }
      if (flag === "--from") {
        from = value;
      } else if (flag === "--name") {
        displayName = value;
      } else if (flag === "--project-name") {
        projectName = value;
      } else if (flag === "--ports-base") {
        const parsed = Number(value);
        if (!Number.isInteger(parsed) || parsed <= 0 || parsed + 2 > MAX_PORT) {
          throw new Error(`Invalid --ports-base value "${value}". Expected an integer port between 1 and ${MAX_PORT - 2}.`);
        }
        portsBase = parsed;
      } else {
        throw new Error(`Unknown option: ${flag}`);
      }
      continue;
    }
    if (!id) {
      id = token;
      continue;
    }
    throw new Error(`Unexpected positional argument: ${token}`);
  }

  if (!id) {
    throw new Error("Usage: node packages/tooling/src/application/command.mjs create <id> [--from example|fieldnotes|starter] [--name \"Display Name\"] [--project-name <name>] [--ports-base <num>] [--dry-run]");
  }

  return {
    id,
    ...(from !== undefined ? { from } : {}),
    ...(displayName !== undefined ? { displayName } : {}),
    ...(projectName !== undefined ? { projectName } : {}),
    ...(portsBase !== undefined ? { portsBase } : {}),
    dryRun,
  };
}

/** Format a concise human-readable summary for the CLI create command. */
export function formatCreateSummary(result) {
  const heading = result.dryRun
    ? `[dry-run] Would scaffold application "${result.id}" from "${result.from}"`
    : `Created application "${result.id}" from "${result.from}"`;
  const lines = [
    heading,
    `  App root:     ${result.appRoot}`,
    `  Project name: ${result.projectName}`,
    `  Ports:        host=${result.ports.host}, client=${result.ports.client}, admin=${result.ports.admin}`,
    `  Files:        ${result.copiedFiles.length} ${result.dryRun ? "to copy" : "copied"}`,
    "",
    "Next steps:",
    ...result.nextSteps.map((step) => `  ${step}`),
  ];
  return `${lines.join("\n")}\n`;
}

function splitFlagToken(token) {
  const eqIndex = token.indexOf("=");
  if (eqIndex === -1) {
    return [token, undefined];
  }
  return [token.slice(0, eqIndex), token.slice(eqIndex + 1)];
}

function allocatePorts({ existingApps, portsBase }) {
  const usedPorts = new Set();
  for (const app of existingApps) {
    for (const port of Object.values(app.ports ?? {})) {
      if (Number.isInteger(port) && port > 0) {
        usedPorts.add(port);
      }
    }
  }

  if (portsBase !== undefined) {
    if (!Number.isInteger(portsBase) || portsBase <= 0 || portsBase + 2 > MAX_PORT) {
      throw new Error(`Invalid portsBase "${portsBase}". Expected an integer between 1 and ${MAX_PORT - 2}.`);
    }
    const candidate = { host: portsBase, client: portsBase + 1, admin: portsBase + 2 };
    const collisions = Object.values(candidate).filter((port) => usedPorts.has(port));
    if (collisions.length > 0) {
      throw new Error(`Requested ports collide with existing applications: ${collisions.join(", ")}.`);
    }
    return candidate;
  }

  const maxExisting = Math.max(...usedPorts, DEFAULT_PORT_FLOOR);
  const base = (Math.floor(maxExisting / PORT_STEP) + 1) * PORT_STEP;
  return { host: base, client: base + 1, admin: base + 2 };
}

function collectTemplateFiles({ sourceRoot, currentDir = sourceRoot, relativePrefix = "" }) {
  const results = [];
  const entries = readdirSync(currentDir, { withFileTypes: true })
    .sort((left, right) => left.name.localeCompare(right.name));

  for (const entry of entries) {
    const relativePath = relativePrefix ? `${relativePrefix}/${entry.name}` : entry.name;
    if (shouldExcludeEntry({ name: entry.name, relativePath, isDirectory: entry.isDirectory() })) {
      continue;
    }
    const fullPath = path.join(currentDir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectTemplateFiles({ sourceRoot, currentDir: fullPath, relativePrefix: relativePath }));
    } else if (entry.isFile()) {
      results.push(relativePath);
    }
  }
  return results;
}

function shouldExcludeEntry({ name, relativePath, isDirectory }) {
  if (isDirectory && EXCLUDED_DIRS.has(name)) {
    return true;
  }
  if (isDirectory && relativePath.startsWith("clients/")) {
    const sub = relativePath.slice("clients/".length);
    if (EXCLUDED_CLIENT_SUBDIRS.has(sub)) {
      return true;
    }
  }
  if (!isDirectory && (relativePath === "release.json" || relativePath === "tests/unit/capability-closure.test.ts")) {
    return true;
  }
  if (!isDirectory && (name === ".env" || (name.startsWith(".env.") && name !== ".env.example"))) {
    return true;
  }
  return false;
}

function copyTemplateFiles({ sourceRoot, targetRoot, files }) {
  mkdirSync(targetRoot, { recursive: true });
  for (const relativePath of files) {
    const sourceFile = path.join(sourceRoot, relativePath);
    const targetFile = path.join(targetRoot, relativePath);
    mkdirSync(path.dirname(targetFile), { recursive: true });
    copyFileSync(sourceFile, targetFile);
  }
}

function rewriteRootManifest({ appRoot, id, from, projectName, ports }) {
  const manifestPath = path.join(appRoot, "package.json");
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  manifest.name = `@xsaas-app/${id}`;
  manifest.xsaas = {
    ...manifest.xsaas,
    id,
    projectName,
    ports,
  };
  delete manifest.xsaas.legacyCatalogRoot;
  delete manifest.xsaas.legacyBindingsPath;

  if (manifest.scripts && typeof manifest.scripts === "object") {
    const appFlagPattern = new RegExp(`--app\\s+${escapeRegExp(from)}(?=\\s|$)`, "g");
    for (const [scriptName, scriptCommand] of Object.entries(manifest.scripts)) {
      if (typeof scriptCommand === "string") {
        manifest.scripts[scriptName] = scriptCommand.replace(appFlagPattern, `--app ${id}`);
      }
    }
  }

  writeJsonFile({ filePath: manifestPath, data: manifest });
}

function rewriteSurfaceManifests({ appRoot, id }) {
  for (const surface of SURFACE_PACKAGES) {
    const manifestPath = path.join(appRoot, surface, "package.json");
    if (!existsSync(manifestPath)) {
      continue;
    }
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    manifest.name = `@xsaas-app/${id}-${surface}`;
    writeJsonFile({ filePath: manifestPath, data: manifest });
  }
}

function rewriteWranglerConfig({ appRoot, id }) {
  const wranglerPath = path.join(appRoot, "host", "wrangler.jsonc");
  if (!existsSync(wranglerPath)) {
    return;
  }
  let content = readFileSync(wranglerPath, "utf8");
  const errors = [];
  const parsed = parse(content, errors, { allowTrailingComma: true });
  if (errors.length > 0) {
    const summary = errors.map((error) => `${printParseErrorCode(error.error)} at ${error.offset}`).join(", ");
    throw new Error(`Failed to parse template wrangler.jsonc: ${summary}`);
  }

  content = updateJsoncValue({ content, jsonPath: ["name"], value: `${id}-local` });
  content = stripTemplateDeploymentSettings({ content, parsed });
  content = rewriteWranglerQueues({ content, parsed, id });
  content = rewriteWranglerStorageBindings({ content, parsed, id });

  writeFileSync(wranglerPath, content, "utf8");
}

function stripTemplateDeploymentSettings({ content, parsed }) {
  if (!parsed || typeof parsed !== "object") {
    return content;
  }
  let nextContent = content;
  const hadRoutes = Object.hasOwn(parsed, "routes");
  for (const key of TEMPLATE_WRANGLER_STRIPPED_KEYS) {
    if (Object.hasOwn(parsed, key)) {
      nextContent = updateJsoncValue({ content: nextContent, jsonPath: [key], value: undefined });
    }
  }
  if (hadRoutes) {
    nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["workers_dev"], value: false });
  }
  if (parsed.vars && typeof parsed.vars === "object" && !Array.isArray(parsed.vars)) {
    for (const key of Object.keys(parsed.vars)) {
      if (isTemplateDeploymentVar(key)) {
        nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["vars", key], value: undefined });
      }
    }
  }
  return nextContent;
}

function isTemplateDeploymentVar(key) {
  return TEMPLATE_DEPLOYMENT_VARS.has(key)
    || TEMPLATE_DEPLOYMENT_VAR_PREFIXES.some((prefix) => key.startsWith(prefix));
}

function rewriteWranglerQueues({ content, parsed, id }) {
  let nextContent = content;
  if (Array.isArray(parsed?.queues?.producers)) {
    for (let index = 0; index < parsed.queues.producers.length; index += 1) {
      const entry = parsed.queues.producers[index];
      if (entry && typeof entry === "object" && Object.hasOwn(entry, "queue")) {
        nextContent = updateJsoncValue({
          content: nextContent,
          jsonPath: ["queues", "producers", index, "queue"],
          value: `${id}-local-scheduler`,
        });
      }
    }
  }
  if (Array.isArray(parsed?.queues?.consumers)) {
    for (let index = 0; index < parsed.queues.consumers.length; index += 1) {
      const entry = parsed.queues.consumers[index];
      if (!entry || typeof entry !== "object") {
        continue;
      }
      if (Object.hasOwn(entry, "queue")) {
        nextContent = updateJsoncValue({
          content: nextContent,
          jsonPath: ["queues", "consumers", index, "queue"],
          value: `${id}-local-scheduler`,
        });
      }
      if (Object.hasOwn(entry, "dead_letter_queue")) {
        nextContent = updateJsoncValue({
          content: nextContent,
          jsonPath: ["queues", "consumers", index, "dead_letter_queue"],
          value: `${id}-local-scheduler-dlq`,
        });
      }
    }
  }
  return nextContent;
}

function rewriteWranglerStorageBindings({ content, parsed, id }) {
  let nextContent = content;
  if (Array.isArray(parsed?.d1_databases)) {
    for (let index = 0; index < parsed.d1_databases.length; index += 1) {
      const entry = parsed.d1_databases[index];
      if (!entry || typeof entry !== "object") {
        continue;
      }
      if (Object.hasOwn(entry, "database_name")) {
        nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["d1_databases", index, "database_name"], value: `${id}-local-db` });
      }
      if (Object.hasOwn(entry, "database_id")) {
        nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["d1_databases", index, "database_id"], value: randomUUID() });
      }
      nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["d1_databases", index, "remote"], value: false });
    }
  }
  if (Array.isArray(parsed?.kv_namespaces)) {
    // Preserve shared namespace identity when multiple bindings (e.g. KV_STORE and OAUTH_KV) share one ID.
    const kvIdMap = new Map();
    for (let index = 0; index < parsed.kv_namespaces.length; index += 1) {
      const entry = parsed.kv_namespaces[index];
      if (!entry || typeof entry !== "object") {
        continue;
      }
      if (Object.hasOwn(entry, "id")) {
        const originalId = typeof entry.id === "string" ? entry.id : String(index);
        let mappedId = kvIdMap.get(originalId);
        if (!mappedId) {
          mappedId = randomUUID().replace(/-/g, "");
          kvIdMap.set(originalId, mappedId);
        }
        nextContent = updateJsoncValue({
          content: nextContent,
          jsonPath: ["kv_namespaces", index, "id"],
          value: mappedId,
        });
      }
      nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["kv_namespaces", index, "remote"], value: false });
    }
  }
  if (Array.isArray(parsed?.r2_buckets)) {
    for (let index = 0; index < parsed.r2_buckets.length; index += 1) {
      const entry = parsed.r2_buckets[index];
      if (!entry || typeof entry !== "object") {
        continue;
      }
      if (Object.hasOwn(entry, "bucket_name")) {
        nextContent = updateJsoncValue({
          content: nextContent,
          jsonPath: ["r2_buckets", index, "bucket_name"],
          value: `${id}-local-bucket`,
        });
      }
      nextContent = updateJsoncValue({ content: nextContent, jsonPath: ["r2_buckets", index, "remote"], value: false });
    }
  }
  return nextContent;
}

function updateJsoncValue({ content, jsonPath, value }) {
  const edits = modify(content, jsonPath, value, { formattingOptions: JSONC_FORMAT_OPTIONS });
  return applyEdits(content, edits);
}

function rewriteConstantsConfig({ appRoot, id, displayName }) {
  const constantsPath = path.join(appRoot, "config", "constants.ts");
  if (!existsSync(constantsPath)) {
    return;
  }
  const snakeId = id.replace(/-/g, "_");
  let content = readFileSync(constantsPath, "utf8");
  content = content
    .replace(/(\bsiteName:\s*")[^"]*(")/, `$1${displayName}$2`)
    .replace(/(\bsiteUrl:\s*getSiteUrl\(")[^"]*("\))/, `$1https://${id}.example.invalid$2`)
    .replace(/(\bgithubRepoUrl:\s*")[^"]*(")/, `$1https://github.com/example/${id}$2`)
    .replace(/(export const SESSION_COOKIE_NAME\s*=\s*")[^"]*(")/, `$1${snakeId}_session$2`)
    .replace(/(export const AUTH_SESSION_PRESENT_COOKIE_NAME\s*=\s*")[^"]*(")/, `$1${snakeId}_session_present$2`);
  writeFileSync(constantsPath, content, "utf8");
}

function rewriteClientConfig({ appRoot, id, displayName }) {
  const configPath = path.join(appRoot, "clients", "client.config.json");
  if (!existsSync(configPath)) {
    return;
  }
  const config = JSON.parse(readFileSync(configPath, "utf8"));
  const envPrefix = upperSnake(id);
  config.product = displayName;
  config.sdkPackage = `@${id}/sdk`;
  config.cliPackage = `@${id}/cli`;
  config.command = id;
  config.envPrefix = envPrefix;
  config.configDirectory = id;
  config.admin = {
    ...config.admin,
    sdkPackage: `@${id}/admin-sdk`,
    cliPackage: `@${id}/admin-cli`,
    command: `${id}-admin`,
    envPrefix: `${envPrefix}_ADMIN`,
    configDirectory: `${id}-admin`,
  };
  writeJsonFile({ filePath: configPath, data: config });
}

function appendTsconfigReference({ repoRoot, id }) {
  const tsconfigPath = path.join(repoRoot, "tsconfig.json");
  if (!existsSync(tsconfigPath)) {
    return;
  }
  const tsconfig = JSON.parse(readFileSync(tsconfigPath, "utf8"));
  const references = Array.isArray(tsconfig.references) ? tsconfig.references : [];
  const referencePath = `./apps/${id}/tsconfig.json`;
  if (references.some((entry) => entry?.path === referencePath)) {
    return;
  }
  tsconfig.references = [...references, { path: referencePath }];
  writeJsonFile({ filePath: tsconfigPath, data: tsconfig });
}

function writeJsonFile({ filePath, data }) {
  writeFileSync(filePath, `${JSON.stringify(data, null, 2)}\n`, "utf8");
}

function titleCase(id) {
  return id
    .split("-")
    .map((segment) => segment.charAt(0).toUpperCase() + segment.slice(1))
    .join(" ");
}

function upperSnake(id) {
  return id.replace(/-/g, "_").toUpperCase();
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}
