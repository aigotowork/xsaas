import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

import { resolveApplicationContext } from "../application/context.mjs";
import { findDeploySiteUrlProblem, siteUrlFromWorkerRoutes } from "../utils/deploy-site-url.mjs";
import { metricsHistoryPath } from "../utils/metrics.mjs";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";

const ACCOUNT_ID = /^[a-f0-9]{32}$/i;
const VARIABLE_PREFIX = /^(?:[A-Z][A-Z0-9_]*_)?$/;
const LOCAL_RESOURCE_ID = /^0+(?:-0+)*[0-9a-f]?$/i;

/** An absent declaration is a local application, never permission to release another product. */
export function readReleaseDeclaration(context) {
  const filename = path.join(context.appRoot, "release.json");
  if (!existsSync(filename)) {
    return undefined;
  }
  const declaration = JSON.parse(readFileSync(filename, "utf8"));
  if (typeof declaration.automatic !== "boolean" || !VARIABLE_PREFIX.test(declaration.githubVariablePrefix)
    || typeof declaration.githubVariablePrefix !== "string" || declaration.migrationStrategy !== "expand-before-deploy") {
    throw new Error(`Application ${context.id} release.json requires automatic, githubVariablePrefix and migrationStrategy=expand-before-deploy.`);
  }
  if (context.id !== "starter" && declaration.githubVariablePrefix === "") {
    throw new Error(`Application ${context.id} must namespace GitHub release inputs.`);
  }
  return declaration;
}

/** Namespace GitHub inputs before public-variable admission; no unprefixed fallback for other apps. */
export function applicationGithubVariablePrefix(context) {
  return readReleaseDeclaration(context)?.githubVariablePrefix ?? `XSAAS_${context.id.toUpperCase().replaceAll("-", "_")}_`;
}

export function selectedGithubVariables({ context, variables }) {
  const prefix = applicationGithubVariablePrefix(context);
  return Object.fromEntries(Object.entries(variables)
    .filter(([name]) => name.startsWith(prefix))
    .map(([name, value]) => [name.slice(prefix.length), value]));
}

/** Pure local preparation: resource checks do not assert token permissions or remote schema state. */
export function planApplicationRelease({ context = resolveApplicationContext(), variables = {} } = {}) {
  const declaration = readReleaseDeclaration(context);
  const inputs = selectedGithubVariables({ context, variables });
  const config = parseWranglerConfig({ context });
  const { target, database, problems: targetProblems } = inspectReleaseTarget({ context, inputs, config });
  const problems = [];
  if (!declaration) {
    problems.push("No release.json declaration; this application has no remote release target.");
  }
  problems.push(...targetProblems);
  return {
    app: context.id,
    automatic: declaration?.automatic ?? false,
    variablePrefix: applicationGithubVariablePrefix(context),
    artifact: `vinext-release-${context.id}`,
    concurrency: `deploy-production-${context.id}`,
    migrationStrategy: declaration?.migrationStrategy,
    target,
    paths: {
      app: path.relative(context.repoRoot, context.appRoot),
      wrangler: path.relative(context.repoRoot, context.wranglerConfigPath),
      builtWrangler: path.relative(context.repoRoot, path.join(context.hostOutputRoot, "server/wrangler.json")),
      candidate: path.relative(context.repoRoot, path.join(context.outputRoot, "release-candidate.json")),
      metrics: path.relative(context.repoRoot, metricsHistoryPath({ context })),
    },
    migrationQuery: `SELECT name FROM "${migrationTable(database)}" ORDER BY id`,
    problems,
  };
}

export function requireReleaseReady(plan) {
  if (plan.problems.length > 0) {
    throw new Error(`Application ${plan.app} is not ready for remote release:\n${plan.problems.join("\n")}`);
  }
}

function inspectReleaseTarget({ context, inputs, config }) {
  const databases = config.d1_databases ?? [];
  const database = databases.find((entry) => entry.binding === "D1_DB");
  const siteUrl = inputs.NEXT_PUBLIC_SITE_URL?.trim() || siteUrlFromWorkerRoutes(config.routes ?? []);
  const problems = [];
  if (!config.name) {
    problems.push("Wrangler Worker name is missing.");
  }
  if (!ACCOUNT_ID.test(config.account_id ?? "") || inputs.CLOUDFLARE_ACCOUNT_ID !== config.account_id) {
    problems.push("Selected CLOUDFLARE_ACCOUNT_ID variable must match the Wrangler account_id.");
  }
  if (config.vars?.CLOUDFLARE_ACCOUNT_ID && config.vars.CLOUDFLARE_ACCOUNT_ID !== config.account_id) {
    problems.push("Runtime CLOUDFLARE_ACCOUNT_ID differs from the Wrangler account_id.");
  }
  if (config.vars?.APP_TEST_MODE !== "false") {
    problems.push("Remote release requires Wrangler APP_TEST_MODE=false.");
  }
  problems.push(...releaseStorageProblems({ context, config, databases, database }));
  const siteProblem = releaseSiteProblem({ siteUrl, config });
  if (siteProblem) {
    problems.push(siteProblem);
  }
  if (inputs.CLOUDFLARE_ZONE_ID && config.vars?.CLOUDFLARE_ZONE_ID && inputs.CLOUDFLARE_ZONE_ID !== config.vars.CLOUDFLARE_ZONE_ID) {
    problems.push("Selected CLOUDFLARE_ZONE_ID differs from the runtime purge target.");
  }
  return {
    target: { worker: config.name, accountId: config.account_id, database: database?.database_name, siteUrl, zoneId: inputs.CLOUDFLARE_ZONE_ID || config.vars?.CLOUDFLARE_ZONE_ID },
    database,
    problems,
  };
}

function releaseStorageProblems({ context, config, databases, database }) {
  const problems = [];
  if (!database?.database_name || !database.database_id || databases.filter((entry) => entry.binding === "D1_DB").length !== 1) {
    problems.push("Exactly one named D1_DB with a database_id is required.");
  }
  for (const binding of [...databases, ...(config.kv_namespaces ?? [])]) {
    const id = binding.database_id ?? binding.id;
    if (binding.remote === false || !id || LOCAL_RESOURCE_ID.test(id)) {
      problems.push(`Binding ${binding.binding} is local-only or has a placeholder identity.`);
    }
  }
  if (database && path.resolve(context.hostRoot, database.migrations_dir ?? "migrations") !== context.migrationRoot) {
    problems.push("D1_DB migrations_dir does not select the application's owned history.");
  }
  return problems;
}

function migrationTable(database) {
  const table = database?.migrations_table ?? "d1_migrations";
  if (!/^[a-zA-Z_][a-zA-Z0-9_]*$/.test(table)) {
    throw new Error("Release migration table must be a plain SQL identifier.");
  }
  return table;
}

function releaseSiteProblem({ siteUrl, config }) {
  if (!siteUrl) {
    return "A production NEXT_PUBLIC_SITE_URL or Worker route is required.";
  }
  const localProblem = findDeploySiteUrlProblem(siteUrl);
  if (localProblem) {
    return localProblem;
  }
  const url = new URL(siteUrl);
  if (url.protocol !== "https:" || url.origin !== siteUrl || url.username || url.password) {
    return "Release site URL must be an HTTPS origin without credentials, path or query.";
  }
  const routes = config.routes ?? [];
  const matchesRoute = routes.some((route) => siteUrlFromWorkerRoutes([route]) === siteUrl);
  const workerDevHostname = `${config.name}.workers.dev`;
  if (!matchesRoute && !(url.hostname === workerDevHostname && config.workers_dev !== false)) {
    return "Release site URL does not match this Worker's routes or enabled workers.dev target.";
  }
}
