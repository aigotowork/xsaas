import { existsSync, readFileSync, readdirSync, realpathSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const WORKSPACE_ROOT = fileURLToPath(new URL("../../../../", import.meta.url));
const APPLICATION_ID = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const ALIASES = new WeakMap();

/** Explicit product selection shared by Node commands, Vite and test orchestration. */
export function resolveApplicationContext({ app = process.env.XSAAS_APP, root = process.env.XSAAS_WORKSPACE_ROOT ?? WORKSPACE_ROOT } = {}) {
  if (typeof app !== "string" || !APPLICATION_ID.test(app)) {
    throw new Error("Select an application with --app <id> or XSAAS_APP; no default application is selected.");
  }
  const repoRoot = realpathSync(root);
  const appRoot = path.join(repoRoot, "apps", app);
  const manifestPath = path.join(appRoot, "package.json");
  if (!existsSync(manifestPath) || realpathSync(appRoot) !== appRoot) {
    throw new Error(`Unknown application: ${app}`);
  }
  const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
  if (manifest.xsaas?.id !== app) {
    throw new Error(`Application ${app} must declare its identity in package.json#xsaas.id.`);
  }
  if (Object.hasOwn(manifest.xsaas, "billingCatalog") && typeof manifest.xsaas.billingCatalog !== "boolean") {
    throw new Error(`Application ${app} package.json#xsaas.billingCatalog must be a boolean.`);
  }
  const httpComposition = Object.hasOwn(manifest.xsaas, "httpComposition") ? manifest.xsaas.httpComposition : "gateway";
  if (httpComposition !== "gateway" && httpComposition !== "browser") {
    throw new Error(`Application ${app} package.json#xsaas.httpComposition must be "gateway" or "browser".`);
  }
  const migrationRoot = path.resolve(appRoot, manifest.xsaas.migrations ?? "db/migrations");
  if (!isWithin({ root: repoRoot, target: migrationRoot })) {
    throw new Error(`Application ${app} migration history must be inside the workspace.`);
  }
  const outputRoot = path.join(appRoot, ".build");
  const cacheRoot = path.join(appRoot, ".cache");
  return Object.freeze({
    id: app,
    projectName: manifest.xsaas.projectName ?? app,
    repoRoot,
    appRoot,
    configRoot: path.join(appRoot, "config"),
    billingCatalog: manifest.xsaas.billingCatalog,
    httpComposition,
    catalogRoot: path.join(appRoot, "catalog"),
    catalogHistoryRoot: manifest.xsaas.legacyCatalogRoot,
    bindingsHistoryPath: manifest.xsaas.legacyBindingsPath,
    hostRoot: path.join(appRoot, "host"),
    clientRoot: path.join(appRoot, "client"),
    adminRoot: path.join(appRoot, "admin"),
    databaseRoot: path.join(appRoot, "db"),
    migrationRoot,
    contentRoot: path.join(appRoot, "content"),
    publicRoot: path.join(appRoot, "public"),
    generatedRoot: path.join(appRoot, "generated"),
    clientsRoot: path.join(appRoot, "clients"),
    envExamplePath: path.join(appRoot, "host/.env.example"),
    wranglerConfigPath: path.join(appRoot, "host/wrangler.jsonc"),
    outputRoot,
    hostOutputRoot: path.join(outputRoot, "host"),
    clientOutputRoot: path.join(outputRoot, "client"),
    adminOutputRoot: path.join(outputRoot, "admin"),
    cacheRoot,
    localStateRoot: path.join(cacheRoot, "cloudflare"),
    ports: Object.freeze({ ...manifest.xsaas.ports }),
  });
}

/** Discover declared applications without importing their runtime or choosing one. */
export function discoverApplications({ root = WORKSPACE_ROOT } = {}) {
  return readdirSync(path.join(root, "apps"), { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && existsSync(path.join(root, "apps", entry.name, "package.json")))
    .map((entry) => resolveApplicationContext({ app: entry.name, root }))
    .sort((left, right) => left.id.localeCompare(right.id));
}

/** One source projection; source extensions are preserved across all three environments. */
export function appAliases(context) {
  if (ALIASES.has(context)) {
    return ALIASES.get(context);
  }
  const packageRoots = {};
  for (const entry of readdirSync(path.join(context.repoRoot, "packages"), { withFileTypes: true })) {
    const directory = path.join(context.repoRoot, "packages", entry.name);
    const manifestPath = path.join(directory, "package.json");
    if (!entry.isDirectory() || !existsSync(manifestPath) || !existsSync(path.join(directory, "src"))) {
      continue;
    }
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    if (manifest.name?.startsWith("@xsaas/")) {
      packageRoots[manifest.name] = path.join(directory, "src");
    }
  }
  const roots = { "@xsaas/app": context.appRoot, ...packageRoots };
  const aliases = {
    vite: Object.entries(roots).map(([find, replacement]) => ({ find: new RegExp(`^${find}/`), replacement: `${replacement}/` })),
    typescript: {
      paths: Object.fromEntries(Object.entries(roots).map(([name, directory]) => [`${name}/*`, [`${directory}/*`]])),
    },
    node: { appRoot: context.appRoot, packageRoots },
  };
  ALIASES.set(context, aliases);
  return aliases;
}

/** Resolve only workspace source projections; other package imports retain native resolution. */
export function resolveSourceSpecifier({ specifier, context }) {
  if (!specifier.startsWith("@xsaas/")) {
    return undefined;
  }
  const projection = appAliases(context).node;
  const roots = { "@xsaas/app": projection.appRoot, ...projection.packageRoots };
  for (const [name, root] of Object.entries(roots)) {
    if (!specifier.startsWith(`${name}/`)) {
      continue;
    }
    const target = path.resolve(root, specifier.slice(name.length + 1));
    if (!isWithin({ root, target })) {
      throw new Error(`Source import escapes ${name}: ${specifier}`);
    }
    return target;
  }
  return undefined;
}

function isWithin({ root, target }) {
  const relative = path.relative(root, target);
  return relative !== ".." && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative);
}
