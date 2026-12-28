import { resolveApplicationContext } from "../application/context.mjs";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { isIP } from "node:net";
import { resolve } from "node:path";
import { parseArgs, parseEnv } from "node:util";
import { applyEdits, modify, parse, printParseErrorCode, type ParseError } from "jsonc-parser";

import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { isAnalyticsSetupDefinition } from "./configuration.ts";
import type { ConfigUpdate, SetupTarget } from "./contracts.ts";
import { setupInputError } from "./report.ts";

const PROJECT_NAME_MAX_LENGTH = 53;
const EMAIL_MAX_LENGTH = 254;
const PROJECT_ROOT = resolveApplicationContext().hostRoot;
export const SETUP_COMMAND = `pnpm app --app ${resolveApplicationContext().id} setup`;

export interface SetupOptions {
  check: boolean;
  yes: boolean;
  help: boolean;
  stripe?: boolean;
  project?: string;
  domain?: string;
  repo?: string;
  email?: string;
  "admin-email"?: string;
  "google-client"?: string;
  language?: string;
}

interface WorkspaceConfig {
  packageName: string;
  constantsContent: string;
  wrangler: {
    name?: string;
    routes?: { pattern?: string; custom_domain?: boolean }[];
    vars?: Record<string, string>;
    d1_databases?: { binding?: string; database_name?: string }[];
  };
  localEnv: Record<string, string>;
}

export function parseSetupOptions({ argv }: { argv: string[] }): SetupOptions {
  const { values } = parseArgs({
    args: argv,
    options: {
      check: { type: "boolean", default: false },
      yes: { type: "boolean", default: false },
      help: { type: "boolean", short: "h", default: false },
      stripe: { type: "boolean" },
      project: { type: "string" },
      domain: { type: "string" },
      repo: { type: "string" },
      email: { type: "string" },
      "admin-email": { type: "string" },
      "google-client": { type: "string" },
      language: { type: "string" },
    },
    allowPositionals: false,
    allowNegative: true,
  });
  if (values.check && values.yes) {
    throw new Error("Use --check for inspection or --yes for configuration; they cannot be combined.");
  }
  return values;
}

export function readWorkspaceConfig(): WorkspaceConfig {
  const errors: ParseError[] = [];
  const wrangler = parse(readFileSync(resolve(PROJECT_ROOT, "wrangler.jsonc"), "utf8"), errors, { allowTrailingComma: true }) as WorkspaceConfig["wrangler"];
  if (errors.length > 0) {
    throw new Error(`Invalid wrangler.jsonc: ${errors.map((error) => printParseErrorCode(error.error)).join(", ")}.`);
  }
  let localEnv: Record<string, string> = {};
  try {
    localEnv = Object.fromEntries(Object.entries(parseEnv(readFileSync(resolve(PROJECT_ROOT, ".env"), "utf8"))).flatMap(([key, value]) => value === undefined ? [] : [[key, value]]));
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") {
      throw new Error("Unable to read the local .env file.", { cause: error });
    }
  }
  const constantsContent = readFileSync(resolve(resolveApplicationContext().configRoot, "constants.ts"), "utf8");
  return { packageName: resolveApplicationContext().projectName, constantsContent, wrangler, localEnv };
}

export function getSetupDefaults({ options, env, workspace, githubLogin }: { options: SetupOptions; env: Record<string, string | undefined>; workspace: WorkspaceConfig; githubLogin?: string }) {
  const currentProject = workspace.packageName.split("/").at(-1) ?? "";
  const project = options.project ?? env.SETUP_PROJECT ?? currentProject;
  const existing = existingProjectDefaults({ workspace, sameProject: project === currentProject });
  return {
    project,
    domain: options.domain ?? env.SETUP_DOMAIN ?? existing.domain ?? "",
    repo: options.repo ?? env.SETUP_REPO ?? existing.repository ?? (githubLogin ? `${githubLogin}/${project}` : ""),
    email: options.email ?? env.SETUP_EMAIL ?? workspace.wrangler.vars?.EMAIL_REPLY_TO ?? "",
    googleClient: options["google-client"] ?? env.SETUP_GOOGLE_CLIENT ?? discoverGoogleClient(),
  };
}

function existingProjectDefaults({ workspace, sameProject }: { workspace: WorkspaceConfig; sameProject: boolean }): { domain?: string; repository?: string } {
  if (!sameProject) {
    return {};
  }
  const domains = workspace.wrangler.routes?.filter((route) => route.custom_domain).map((route) => route.pattern).filter(Boolean) ?? [];
  return {
    domain: domains.length === 1 ? domains[0] : "",
    repository: /(?:export const GITHUB_REPO_URL\s*=|githubRepoUrl:)\s*["']https:\/\/github\.com\/([^"']+)["']/.exec(workspace.constantsContent)?.[1],
  };
}

export function validateSetupTarget({ project, domain, repo, email }: { project: string; domain: string; repo: string; email: string }): SetupTarget {
  const projectName = project.trim().toLowerCase();
  if (projectName.length > PROJECT_NAME_MAX_LENGTH || !/^[a-z](?:[a-z0-9-]*[a-z0-9])?$/.test(projectName)) {
    throw setupInputError(`Project name must start with a letter, contain lowercase letters, numbers or dashes, and be at most ${PROJECT_NAME_MAX_LENGTH} characters.`);
  }
  const hostname = normalizeHostname({ domain });
  const repository = repo.trim();
  validateSetupRepository(repository);
  const address = email.trim();
  if (address.length > EMAIL_MAX_LENGTH || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
    throw setupInputError("Specify a valid reply-to email using --email or SETUP_EMAIL.");
  }
  return { projectName, hostname, repository, email: address };
}

export function validateSetupRepository(repository: string): void {
  const parts = repository.split("/");
  if (parts.length !== 2 || !/^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/.test(parts[0]) || !/^[A-Za-z0-9._-]{1,100}$/.test(parts[1]) || parts[1] === "." || parts[1] === "..") {
    throw setupInputError("Select the GitHub repository explicitly as OWNER/REPO on github.com using --repo or SETUP_REPO.");
  }
}

function applyJsoncUpdates({ content, updates }: { content: string; updates: ConfigUpdate[] }): string {
  let result = content;
  for (const update of updates) {
    result = applyEdits(result, modify(result, update.path, update.value, { formattingOptions: { insertSpaces: true, tabSize: 4 } }));
  }
  return result;
}

export function writeProjectConfig({ target, updates }: { target: SetupTarget; updates: ConfigUpdate[] }): void {
  const wranglerPath = resolve(PROJECT_ROOT, "wrangler.jsonc");
  const packagePath = resolve(resolveApplicationContext().appRoot, "package.json");
  const constantsPath = resolve(resolveApplicationContext().configRoot, "constants.ts");
  const constants = updateProjectConstants({ content: readFileSync(constantsPath, "utf8"), target });
  const wrangler = applyJsoncUpdates({ content: readFileSync(wranglerPath, "utf8"), updates });
  const packageContent = applyJsoncUpdates({ content: readFileSync(packagePath, "utf8"), updates: [{ path: ["xsaas", "projectName"], value: target.projectName }] });
  writeFileSync(wranglerPath, wrangler);
  writeFileSync(packagePath, packageContent);
  writeFileSync(constantsPath, constants);
}

export function updateProjectConstants({ content, target }: { content: string; target: SetupTarget }): string {
  const replacements = [
    { expression: /((?:export const SITE_NAME\s*=|siteName:)\s*)["'][^"']*["']/, value: target.projectName },
    { expression: /((?:export const SITE_URL\s*=|siteUrl:)\s*getSiteUrl\(\s*)["'][^"']*["']/, value: `https://${target.hostname}` },
  ];
  let result = content;
  for (const replacement of replacements) {
    if (!replacement.expression.test(result)) {
      throw setupInputError("config/constants.ts no longer matches the template's project constants; update those values manually before setup.");
    }
    result = result.replace(replacement.expression, (_match, prefix: string) => `${prefix}${JSON.stringify(replacement.value)}`);
  }
  result = result.replace(/((?:export const GITHUB_REPO_URL\s*=|githubRepoUrl:)\s*)["'][^"']*["']/, (_match, prefix: string) => `${prefix}${JSON.stringify(`https://github.com/${target.repository}`)}`);
  return result;
}

export function projectResourceReset({ workspace, target, env }: { workspace: WorkspaceConfig; target: SetupTarget; env: Record<string, string | undefined> }): { env: Record<string, string>; wrangler: ConfigUpdate[] } {
  if (workspace.packageName === target.projectName) {
    return { env: {}, wrangler: [] };
  }
  const names = new Set([...Object.keys(env), ...Object.keys(workspace.wrangler.vars ?? {})]);
  const keys = [...names].filter((name) => /^(?:STRIPE_PRICE_[A-Z0-9_]+|STRIPE_PORTAL_CONFIG_ID|STRIPE_WEBHOOK_SECRET|TURNSTILE_SECRET_KEY|NEXT_PUBLIC_TURNSTILE_SITE_KEY)$/.test(name));
  const resetEnv = Object.fromEntries([
    ...keys.map((name) => [name, ""]),
    ...getConfigDefinitions().filter(isAnalyticsSetupDefinition).map((definition) => [definition.name, definition.defaultValue ?? ""]),
  ]);
  return {
    env: resetEnv,
    wrangler: Object.entries(resetEnv).filter(([name, value]) => value !== "" || name in (workspace.wrangler.vars ?? {})).map(([name, value]) => ({ path: ["vars", name], value: value === "" ? undefined : value })),
  };
}

function normalizeHostname({ domain }: { domain: string }): string {
  let url: URL;
  try {
    url = new URL(domain.includes("://") ? domain.trim() : `https://${domain.trim()}`);
  } catch {
    throw setupInputError("Specify a production hostname using --domain or SETUP_DOMAIN.");
  }
  const hostname = url.hostname.replace(/\.$/, "").toLowerCase();
  if (!isHttpsOrigin(url) || !isPublicHostname(hostname)) {
    throw setupInputError("The production domain must be a public HTTPS hostname without a port, path, query, or credentials.");
  }
  return hostname;
}

function isHttpsOrigin(url: URL): boolean {
  return url.protocol === "https:" && !url.username && !url.password && !url.port && url.pathname === "/" && !url.search && !url.hash;
}

function isPublicHostname(hostname: string): boolean {
  return hostname.length <= 253 && !isIP(hostname) && hostname.includes(".") && hostname.split(".").every((label) => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(label));
}

function discoverGoogleClient(): string {
  const files = readdirSync(PROJECT_ROOT).filter((name) => name.startsWith("client_secret_") && name.endsWith(".json"));
  return files.length === 1 ? resolve(PROJECT_ROOT, files[0]) : "";
}
