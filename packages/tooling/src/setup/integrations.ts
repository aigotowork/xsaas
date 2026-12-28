/** @aiPurpose Inspect and prepare GitHub CI and Google sign-in without exposing credentials. */
import { open } from "node:fs/promises";
import { resolveApplicationContext } from "../application/context.mjs";
import { applicationGithubVariablePrefix } from "../operations/release-plan.mjs";
import { SETUP_COMMAND, validateSetupRepository } from "./config.ts";

import { setupFinding, type SetupFinding } from "./report.ts";
import type { RunCommand, SetupChanges, SetupProviderInput } from "./contracts.ts";
import { describeSetupVariable, selectSetupEnvironment } from "./configuration.ts";

const GOOGLE_CLIENT_MAX_BYTES = 64 * 1024;
const GOOGLE_PROBE_TIMEOUT_MS = 15_000;
const GOOGLE_AUTHORIZATION_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GITHUB_NAME = /^[A-Za-z0-9][A-Za-z0-9-]{0,38}$/;
const GITHUB_VARIABLE_NAME = /^[A-Z_][A-Z0-9_]{0,254}$/;

/**
 * @aiPurpose Discover the selected integrations and proposed local configuration with reads only.
 * @aiUsage Keep env values private; pass this inspection to apply after confirming the target.
 */
export async function inspectIntegrations({
  target,
  env,
  run,
  googleClientFile,
  githubLogin,
  fetchImpl = fetch,
}: InspectIntegrationsInput): Promise<IntegrationInspection> {
  validateSetupRepository(target.repository);
  const origin = targetOrigin(target.hostname);
  const [github, googleChanges] = await Promise.all([
    inspectGithub({ repository: target.repository, run, githubLogin }),
    inspectGoogle({ origin, env, googleClientFile, fetchImpl }),
  ]);
  const pendingNames = github.status === "unavailable" ? [] : Object.keys(githubVariableUpdates({ env, origin, current: github.variables }));
  const ciTokenStatus = githubCiTokenStatus({ github, env });

  return {
    ...googleChanges,
    github,
    findings: integrationFindings({ google: googleChanges.google, github, env, pendingNames }),
    checkActions: [
      ...(github.status === "missing" ? ["Create the selected private GitHub repository by applying setup."] : []),
      ...pendingNames.map((name) => `Synchronize GitHub variable ${name} by applying setup.`),
      ...(github.status !== "unavailable" && ciTokenStatus === "pending"
        ? [`CLOUDFLARE_API_TOKEN is supplied locally, but the GitHub Actions secret is missing. Run ${SETUP_COMMAND} and confirm the plan to copy it securely; --check never synchronizes secrets.`]
        : []),
    ],
    messages: [
      ...googleChanges.messages,
      github.login ? `GitHub login: ${github.login}; selected repository: ${github.repository}.` : "GitHub login unavailable.",
      ...(github.status === "missing" ? ["The selected GitHub repository will be created privately on apply."] : []),
      ...(pendingNames.length ? [`GitHub variables to synchronize: ${pendingNames.join(", ")}.`] : []),
      ...(ciTokenStatus === "configured" ? ["GitHub Actions already has CLOUDFLARE_API_TOKEN; it will be preserved."] : []),
    ],
    manualActions: [...googleChanges.manualActions, ...githubManualActions({ github, env })],
  };
}

/**
 * @aiPurpose Apply confirmed GitHub configuration sequentially and return local Google changes.
 * @aiUsage Supply composed Cloudflare/billing env; the runner must keep stdin and raw output private.
 */
export async function applyIntegrations({
  inspection,
  target,
  env,
  run,
}: SetupProviderInput & { inspection: IntegrationInspection }): Promise<SetupChanges> {
  validateSetupRepository(target.repository);
  const origin = targetOrigin(target.hostname);
  const { github, google } = inspection;
  if (github.repository !== target.repository || google.origin !== origin) {
    throw new Error("The integration target changed after inspection; inspect the selected target again.");
  }

  const changes: SetupChanges = {
    wrangler: [...inspection.wrangler],
    env: { ...inspection.env },
    messages: [],
    manualActions: [...google.manualActions],
    findings: (inspection.findings ?? []).filter((finding) => finding.code.startsWith("google.")),
  };
  if (github.status === "unavailable") {
    changes.manualActions.push(...githubManualActions({ github, env }));
    changes.findings?.push(...githubFindings({ github, env }));
    return changes;
  }

  if (github.status === "missing") {
    const created = await githubCommand({ run, args: ["repo", "create", github.repository, "--private"] });
    if (created.code !== 0) {
      throw new Error("GitHub repository creation did not complete successfully; rerun setup --check before retrying.");
    }
    changes.messages.push("Created the selected private GitHub repository.");
  }

  const variables = githubVariableUpdates({ env, origin, current: github.variables });
  for (const [name, value] of Object.entries(variables)) {
    const result = await githubCommand({
      run,
      args: ["variable", "set", name, "--repo", github.repository],
      input: value,
    });
    if (result.code !== 0) {
      throw new Error(`GitHub variable ${name} could not be synchronized; rerun setup --check before retrying.`);
    }
    changes.messages.push(`Synchronized GitHub variable ${name}.`);
  }

  const secretNames = [...github.secretNames];
  const ciSecretName = `${applicationGithubVariablePrefix(resolveApplicationContext())}CLOUDFLARE_API_TOKEN`;
  if (githubCiTokenStatus({ github, env }) === "pending") {
    const result = await githubCommand({
      run,
      args: ["secret", "set", ciSecretName, "--app", "actions", "--repo", github.repository],
      input: env.CLOUDFLARE_API_TOKEN,
    });
    if (result.code !== 0) {
      throw new Error("GitHub Actions secret configuration could not be confirmed; rerun setup --check before retrying.");
    }
    secretNames.push(ciSecretName);
    changes.messages.push(`Configured GitHub Actions secret ${ciSecretName} from local input. GitHub's deployment runner can now use it; no application deployment was started.`);
  }
  changes.manualActions.push(...githubManualActions({ github: { ...github, secretNames }, env }));
  changes.findings?.push(...githubFindings({ github: { ...github, status: "ready", secretNames }, env }), setupFinding({ code: "github.applied", kind: "automatic", status: "complete" }));
  return changes;
}

function integrationFindings({ google, github, env, pendingNames }: { google: GoogleInspection; github: GithubInspection; env: SetupProviderInput["env"]; pendingNames: string[] }): SetupFinding[] {
  const code = google.status === "accepted" ? "google.accepted" : google.status === "rejected" ? "google.rejected" : google.status === "unverified" ? "google.network" : google.manualActions.length ? "google.credentials" : "google.disabled";
  return [
    setupFinding({ code, kind: google.manualActions.length ? "manual" : "notice", args: { origin: google.origin, redirectUri: `${google.origin}/api/auth/callback/google` } }),
    ...githubFindings({ github, env }),
    ...(github.status === "missing" ? [setupFinding({ code: "github.repository", kind: "automatic" })] : []),
    ...pendingNames.map((name) => setupFinding({ code: "github.variable", kind: "automatic", args: { name } })),
    ...(github.status !== "unavailable" && githubCiTokenStatus({ github, env }) === "pending" ? [setupFinding({ code: "github.token-sync", kind: "automatic" })] : []),
  ];
}

function githubFindings({ github, env }: { github: GithubInspection; env: SetupProviderInput["env"] }): SetupFinding[] {
  if (github.status === "unavailable") {
    return [setupFinding({ code: "github.access", kind: "manual" })];
  }
  return [
    ...["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID"].filter((name) => !env[name]?.trim()).map((name) => setupFinding({ code: "github.target", kind: "manual", args: { name } })),
    ...(githubCiTokenStatus({ github, env }) === "missing" ? [setupFinding({ code: "github.token", kind: "manual" })] : []),
  ];
}

async function inspectGithub({ repository, run, githubLogin }: { repository: string; run: RunCommand; githubLogin?: string }): Promise<GithubInspection> {
  const github: GithubInspection = { repository, status: "unavailable", variables: {}, secretNames: [] };
  github.login = await resolveGithubLogin({ githubLogin, run });
  if (!github.login) {
    github.problem = "Authenticate the intended GitHub account with gh auth login --hostname github.com, then rerun setup.";
    return github;
  }

  const repoResult = await githubCommand({ run, args: ["api", `repos/${repository}`, "--hostname", "github.com"] });
  if (repoResult.code !== 0) {
    if (/\(HTTP 404\)/.test(repoResult.stderr)) {
      github.status = "missing";
    } else {
      github.problem = "GitHub repository discovery failed; check access to the selected repository and rerun setup.";
    }
    return github;
  }
  const repo = parseJson(repoResult.stdout);
  if (!isRecord(repo) || typeof repo.full_name !== "string") {
    github.problem = "GitHub returned an unreadable repository response; rerun setup after checking CLI access.";
    return github;
  }
  if (repo.full_name.toLowerCase() !== repository.toLowerCase()) {
    throw new Error("GitHub resolved a different owner or repository; select the intended repository explicitly.");
  }
  if ([repo.archived, repo.disabled].includes(true)) {
    github.problem = "The selected GitHub repository is archived or disabled; select an active repository.";
    return github;
  }

  const config = await readGithubActions({ repository, run });
  if (!config) {
    github.problem = "GitHub Actions configuration could not be inspected; grant repository variables/secrets access and rerun setup.";
    return github;
  }
  return { ...github, ...config, status: "ready" };
}

async function resolveGithubLogin({ githubLogin, run }: { githubLogin?: string; run: RunCommand }): Promise<string | undefined> {
  if (githubLogin !== undefined) {
    if (!GITHUB_NAME.test(githubLogin)) {
      throw new Error("The discovered GitHub login is invalid; authenticate the intended account and inspect again.");
    }
    return githubLogin;
  }
  const auth = await githubCommand({
    run,
    args: ["auth", "status", "--hostname", "github.com", "--active", "--no-refresh", "--json", "hosts"],
  });
  if (auth.code !== 0) {
    return undefined;
  }
  return activeGithubLogin(parseJson(auth.stdout));
}

function activeGithubLogin(authData: unknown): string | undefined {
  const hosts = isRecord(authData) && isRecord(authData.hosts) ? authData.hosts["github.com"] : undefined;
  const active = Array.isArray(hosts)
    ? hosts.find((host: unknown) => isRecord(host) && host.active === true && host.state === "success")
    : undefined;
  return isRecord(active) && typeof active.login === "string" && GITHUB_NAME.test(active.login) ? active.login : undefined;
}

async function readGithubActions({ repository, run }: { repository: string; run: RunCommand }) {
  const [variables, secrets] = await Promise.all([
    githubCommand({ run, args: ["variable", "list", "--repo", repository, "--json", "name,value"] }),
    githubCommand({ run, args: ["secret", "list", "--app", "actions", "--repo", repository, "--json", "name"] }),
  ]);
  return variables.code === 0 && secrets.code === 0
    ? parseGithubConfiguration({ variableRows: parseJson(variables.stdout), secretRows: parseJson(secrets.stdout) })
    : undefined;
}

function parseGithubConfiguration({ variableRows, secretRows }: { variableRows: unknown; secretRows: unknown }): Pick<GithubInspection, "variables" | "secretNames"> | undefined {
  if (!Array.isArray(variableRows) || !Array.isArray(secretRows)) {
    return undefined;
  }
  const validVariables = variableRows.every((row: unknown): row is { name: string; value: string } =>
    isRecord(row) && typeof row.name === "string" && GITHUB_VARIABLE_NAME.test(row.name) && typeof row.value === "string");
  const validSecrets = secretRows.every((row: unknown): row is { name: string } =>
    isRecord(row) && typeof row.name === "string" && GITHUB_VARIABLE_NAME.test(row.name));
  if (!validVariables || !validSecrets) {
    return undefined;
  }
  return {
    variables: Object.fromEntries(variableRows.map((row) => [row.name, row.value])),
    secretNames: secretRows.map((row) => row.name),
  };
}

async function inspectGoogle({ origin, env, googleClientFile, fetchImpl }: InspectGoogleInput): Promise<GoogleChanges> {
  let clientId = env.GOOGLE_CLIENT_ID;
  let clientSecret = env.GOOGLE_CLIENT_SECRET;
  let project: string | undefined;
  if (googleClientFile) {
    const client = await readGoogleClient(googleClientFile);
    clientId = client.client_id;
    clientSecret = client.client_secret;
    project = client.project_id;
  }
  const google: GoogleInspection = { origin, status: "disabled", manualActions: [] };
  const changes: GoogleChanges = { wrangler: [], env: {}, messages: [], manualActions: google.manualActions, google };
  if (!clientId && !clientSecret) {
    changes.messages.push("Optional Google sign-in is not configured.");
    return changes;
  }
  if (!clientId || !clientSecret) {
    google.manualActions.push(`To enable Google sign-in, provide both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET or select --google-client FILE. ${describeSetupVariable("GOOGLE_CLIENT_ID")} ${describeSetupVariable("GOOGLE_CLIENT_SECRET")}`);
    return changes;
  }
  validateGoogleCredentials({ clientId, clientSecret });
  changes.env = { GOOGLE_CLIENT_ID: clientId, GOOGLE_CLIENT_SECRET: clientSecret };
  changes.wrangler.push({ path: ["vars", "GOOGLE_CLIENT_ID"], value: clientId });
  const redirectUri = `${origin}/api/auth/callback/google`;
  google.status = await probeGoogleCallback({ clientId, redirectUri, fetchImpl });
  if (google.status === "accepted") {
    changes.messages.push(`Google accepts ${redirectUri}; no sign-in was performed.`);
    return changes;
  }
  google.manualActions.push(googleConsoleAction({ google, clientId, project, redirectUri }));
  return changes;
}

function googleConsoleAction({ google, clientId, project, redirectUri }: { google: GoogleInspection; clientId: string; project?: string; redirectUri: string }): string {
  if (google.status === "unverified") {
    return "Google callback acceptance could not be verified. Check network/proxy access to https://accounts.google.com and rerun setup --check.";
  }
  const consoleUrl = new URL(`https://console.cloud.google.com/auth/clients/${clientId}`);
  const projectId = project ?? clientId.match(/^\d+/)?.[0];
  if (projectId) {
    consoleUrl.searchParams.set("project", projectId);
  }
  return `Google rejected the production callback/client. Open ${consoleUrl.toString()}; verify the intended web client, add authorized JavaScript origin ${google.origin} and authorized redirect URI ${redirectUri}, preserve existing entries, and Save. The downloaded JSON does not update Google Console.`;
}

async function probeGoogleCallback({ clientId, redirectUri, fetchImpl }: { clientId: string; redirectUri: string; fetchImpl: typeof fetch }): Promise<GoogleInspection["status"]> {
  const url = new URL(GOOGLE_AUTHORIZATION_URL);
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    scope: "openid profile email",
    state: "setup-callback-check",
    code_challenge: "qOQ67TX6iRY8rKtZ6alRUCYJUcSUm2fR0WSfvaJg6aw",
    code_challenge_method: "S256",
  }).toString();
  const probe = await fetchImpl(url, {
    redirect: "follow",
    credentials: "omit",
    signal: AbortSignal.timeout(GOOGLE_PROBE_TIMEOUT_MS),
  }).then(async (response) => ({ ok: response.ok, url: response.url, body: await response.text() })).catch(() => undefined);
  return googleCallbackStatus(probe);
}

function googleCallbackStatus(probe: GoogleProbe | undefined): GoogleInspection["status"] {
  if (!probe) {
    return "unverified";
  }
  if (/redirect_uri_mismatch|invalid_client|deleted_client/.test(probe.body)) {
    return "rejected";
  }
  const page = URL.parse(probe.url);
  if (!probe.ok || page?.hostname !== "accounts.google.com") {
    return "unverified";
  }
  return /^\/(?:v\d+\/signin\/identifier|ServiceLogin)(?:\/|$)/.test(page.pathname) ? "accepted" : "unverified";
}

async function readGoogleClient(path: string): Promise<GoogleClient> {
  const handle = await open(path, "r").catch(() => undefined);
  if (!handle) {
    throw new Error("The selected Google credentials file could not be opened.");
  }
  const data = await (async () => {
    const stat = await handle.stat().catch(() => undefined);
    if (!stat) {
      throw new Error("The selected Google credentials file could not be read.");
    }
    if (!stat.isFile() || stat.size > GOOGLE_CLIENT_MAX_BYTES) {
      throw new Error("The selected Google credentials must be a regular JSON file no larger than 64 KiB.");
    }
    const buffer = Buffer.alloc(GOOGLE_CLIENT_MAX_BYTES + 1);
    let length = 0;
    while (length < buffer.length) {
      const { bytesRead } = await handle.read(buffer, length, buffer.length - length, length).catch(() => {
        throw new Error("The selected Google credentials file could not be read.");
      });
      if (bytesRead === 0) {
        break;
      }
      length += bytesRead;
    }
    if (length > GOOGLE_CLIENT_MAX_BYTES) {
      throw new Error("The selected Google credentials file exceeds 64 KiB.");
    }
    return parseJson(buffer.toString("utf8", 0, length));
  })().finally(() => handle.close().catch(() => undefined));
  const web = isRecord(data) ? data.web : undefined;
  if (!isRecord(web) || typeof web.client_id !== "string" || typeof web.client_secret !== "string") {
    throw new Error("The selected JSON must contain web OAuth client_id and client_secret fields.");
  }
  validateGoogleCredentials({ clientId: web.client_id, clientSecret: web.client_secret });
  const project = typeof web.project_id === "string" && /^[a-z0-9-]{1,64}$/.test(web.project_id) ? web.project_id : undefined;
  return { client_id: web.client_id, client_secret: web.client_secret, project_id: project };
}

function validateGoogleCredentials({ clientId, clientSecret }: { clientId: string; clientSecret: string }): void {
  if (clientId.length > 256 || !/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId) || clientSecret.length > 512 || !clientSecret || /\s|\p{Cc}/u.test(clientSecret)) {
    throw new Error("Google credentials must contain a valid web client ID and a nonempty single-line secret.");
  }
}

function githubVariableUpdates({ env, origin, current }: { env: SetupProviderInput["env"]; origin: string; current: Record<string, string> }): Record<string, string> {
  const values = { ...selectSetupEnvironment({ environment: env, destination: "github-variable" }), NEXT_PUBLIC_SITE_URL: origin };
  const prefix = applicationGithubVariablePrefix(resolveApplicationContext());
  const variables = Object.fromEntries(Object.entries(values).map(([name, value]) => [`${prefix}${name}`, value]));
  for (const name of Object.keys(variables)) {
    if (current[name] === variables[name]) {
      delete variables[name];
    }
  }
  return variables;
}

function githubCiTokenStatus({ github, env }: { github: GithubInspection; env: SetupProviderInput["env"] }): "configured" | "pending" | "missing" {
  if (github.secretNames.includes(`${applicationGithubVariablePrefix(resolveApplicationContext())}CLOUDFLARE_API_TOKEN`)) {
    return "configured";
  }
  return env.CLOUDFLARE_API_TOKEN?.trim() ? "pending" : "missing";
}

function githubManualActions({ github, env }: { github: GithubInspection; env: SetupProviderInput["env"] }): string[] {
  if (github.status === "unavailable") {
    return [github.problem ?? "Inspect GitHub authentication and repository access before applying setup."];
  }
  const actions: string[] = [];
  for (const name of ["CLOUDFLARE_ACCOUNT_ID", "CLOUDFLARE_ZONE_ID"]) {
    if (!env[name]?.trim()) {
      actions.push(`Resolve ${name} for the selected Cloudflare target before configuring GitHub Actions.`);
    }
  }
  if (githubCiTokenStatus({ github, env }) === "missing") {
    actions.push("Securely supply an existing persistent CLOUDFLARE_API_TOKEN scoped to the selected Cloudflare account/zone, or create one at https://dash.cloudflare.com/profile/api-tokens. A suitable durable token can be reused across your projects; Wrangler OAuth credentials cannot be used as a GitHub Actions secret.");
  }
  return actions;
}

async function githubCommand({ run, args, input }: { run: RunCommand; args: string[]; input?: string }) {
  return run({ command: "gh", args, input, env: { GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" } })
    .catch(() => ({ code: 1, stdout: "", stderr: "" }));
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function targetOrigin(hostname: string): string {
  const origin = `https://${hostname}`;
  const url = URL.parse(origin);
  if (!url || url.origin !== origin || url.pathname !== "/" || url.port || url.username || url.password || url.search || url.hash) {
    throw new Error("The setup domain must be a hostname without a path, port, or credentials.");
  }
  return origin;
}

interface InspectIntegrationsInput extends SetupProviderInput {
  googleClientFile?: string;
  githubLogin?: string;
  fetchImpl?: typeof fetch;
}

interface IntegrationInspection extends SetupChanges {
  github: GithubInspection;
  google: GoogleInspection;
  checkActions: string[];
}

interface GithubInspection {
  login?: string;
  repository: string;
  status: "ready" | "missing" | "unavailable";
  variables: Record<string, string>;
  secretNames: string[];
  problem?: string;
}

interface GoogleInspection {
  origin: string;
  status: "accepted" | "rejected" | "unverified" | "disabled";
  manualActions: string[];
}

interface GoogleChanges extends SetupChanges {
  google: GoogleInspection;
}

interface InspectGoogleInput {
  origin: string;
  env: SetupProviderInput["env"];
  googleClientFile?: string;
  fetchImpl: typeof fetch;
}

interface GoogleClient {
  client_id: string;
  client_secret: string;
  project_id?: string;
}

interface GoogleProbe {
  ok: boolean;
  url: string;
  body: string;
}
