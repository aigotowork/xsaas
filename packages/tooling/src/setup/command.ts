import { resolveApplicationContext } from "../application/context.mjs";
import { applicationGithubVariablePrefix } from "../operations/release-plan.mjs";
/** @aiPurpose Compose setup inspection and confirmed application while preserving reports and exit codes. */
import { resolve } from "node:path";
import { upsertEnvVars } from "../utils/env-file.mjs";
import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { applyStripe, inspectStripe, STRIPE_APPLICATION_KEYS } from "./billing.ts";
import { applyCloudflare, createSetupDatabase, inspectCloudflare } from "./cloudflare.ts";
import { getSetupDefaults, parseSetupOptions, projectResourceReset, readWorkspaceConfig, updateProjectConstants, validateSetupTarget, writeProjectConfig, type SetupOptions } from "./config.ts";
import { describeSetupVariable, getSetupDefinition, inspectSetupAnalytics, isAnalyticsSetupDefinition, selectSetupEnvironment, selectSetupTurnstile } from "./configuration.ts";
import type { SetupChanges, SetupQueryDatabase, SetupTarget } from "./contracts.ts";
import { applyIntegrations, inspectIntegrations } from "./integrations.ts";
import { formatSetupReport, resolveSetupLocale, setupFinding, setupInputProblem, type SetupFinding, type SetupLocale, type SetupReport } from "./report.ts";
import type { AdministratorInspection } from "./admin-model.ts";
import { promptLine, promptSecret, runCommand } from "./runtime.ts";
import { HELP, printSetupPlan, printTarget, printManualActions, printPreparationResult, printCheckActions, printMessages, administratorReport, administratorFinding, providerFindings, replaceProviderFindings, type SetupLog } from "./command-output.ts";

const PROJECT_ROOT = resolveApplicationContext().hostRoot;
const APPLICATION = resolveApplicationContext();

export async function runSetup({ argv, onReport }: { argv: string[]; onReport?: (report: SetupReport) => void }): Promise<number> {
  const report: SetupReport = { version: 1, phase: argv.includes("--check") ? "check" : "apply", status: "running", findings: [] };
  let locale: SetupLocale = "en";
  const publish = () => onReport?.(structuredClone(report));
  try {
    const options = parseSetupOptions({ argv });
    locale = resolveSetupLocale(options.language);
    if (options.help) {
      console.log(HELP);
      return 0;
    }
    // English retains the existing CLI transcript; other locales expose it on the diagnostic stream.
    const log: SetupLog = locale === "en" ? console.log : console.error;
    const context = await inspectSetup({ options, log, report });
    const { cloudflare, integrations, stripe, administrator, analytics } = context;
    printMessages({ messages: [...cloudflare.messages, ...integrations.messages, ...stripe.messages, ...administrator.messages, ...analytics.messages], log });
    report.findings = [
      ...providerFindings({ provider: cloudflare, product: "Cloudflare", pending: cloudflare.checkActions }),
      ...providerFindings({ provider: integrations, product: "GitHub/Google", pending: integrations.checkActions }),
      ...providerFindings({ provider: stripe, product: "Stripe" }),
      ...providerFindings({ provider: analytics, product: "Analytics" }),
      ...context.configFindings, administratorFinding(administrator), setupFinding({ code: "setup.scope" }),
    ];
    if (["CLOUDFLARE_S3_ACCESS_KEY", "CLOUDFLARE_S3_SECRET_KEY", "CLOUDFLARE_S3_ENDPOINT"].some((name) => context.env[name])) {
      report.findings.push(setupFinding({ code: "s3.local" }));
      log("  Optional CLOUDFLARE_S3_* settings detected: these are R2 S3-client credentials for external uploads/backups. This app uses the R2_BUCKET Worker binding, so setup leaves them local and does not upload them to GitHub or Worker secrets. They do not replace CLOUDFLARE_API_TOKEN or enable Cloudflare Images.");
    }
    publish();
    let code: number;
    if (options.check) {
      const prerequisites = [...cloudflare.manualActions, ...integrations.manualActions, ...stripe.manualActions, ...administrator.manualActions, ...analytics.manualActions];
      const pending = [...cloudflare.checkActions, ...integrations.checkActions, ...context.configActions];
      if (administrator.status !== "ready" && administrator.manualActions.length === 0) {
        pending.push("Initial administrator setup is pending. Run setup to create or promote the selected operator after D1 migrations succeed.");
      }
      printCheckActions({ prerequisites, pending, log });
      log("Inspection complete; no project files or remote resources were changed. This checks setup configuration, not an end-to-end deployment, payment or Analytics ingestion.");
      code = prerequisites.length + pending.length > 0 ? 2 : 0;
    } else {
      code = await applySetup({ context, report, publish });
    }
    if (report.status !== "cancelled") {
      report.status = code === 0 ? "ready" : "incomplete";
    }
    publish();
    console.log(formatSetupReport({ report, locale }));
    return code;
  } catch (error) {
    report.status = "failed";
    const problem = setupInputProblem(error);
    if (problem) {
      report.findings.push(setupFinding({ code: "setup.input", kind: "manual", args: { problem } }));
    }
    report.findings.push(setupFinding({ code: "setup.failure", kind: "manual", args: { product: report.phase } }));
    publish();
    console.log(formatSetupReport({ report, locale }));
    throw error;
  }
}

async function inspectSetup({ options, log, report }: { options: SetupOptions; log: SetupLog; report: SetupReport }) {
  const workspace = readWorkspaceConfig();
  const { env, adminPassword } = setupEnvironment({ workspace, options });
  const interactive = setupUsesTerminal(options);
  assertPersistentToken({ env });
  const featureEnvironment = Object.fromEntries(getConfigDefinitions().filter((definition) => definition.group === "features" && !isAnalyticsSetupDefinition(definition)).map((definition) => [definition.name, env[definition.name]]));
  selectSetupEnvironment({ environment: featureEnvironment, destination: "worker-var" });
  selectSetupTurnstile({ environment: env, vars: workspace.wrangler.vars });
  const preliminary = getSetupDefaults({ options, env, workspace });
  if (!interactive) {
    const target = validateSetupTarget({ ...preliminary, repo: preliminary.repo || "pending/pending" });
    updateProjectConstants({ content: workspace.constantsContent, target });
  }
  const login = preliminary.repo ? undefined : await runCommand({ command: "gh", args: ["api", "user", "--hostname", "github.com", "--jq", ".login"], env: { GH_HOST: "github.com", GH_PROMPT_DISABLED: "1" } });
  const githubLogin = login?.code === 0 ? login.stdout.trim() : undefined;
  const inputs = getSetupDefaults({ options, env, workspace, githubLogin });
  let adminEmail = options["admin-email"] ?? env.SETUP_ADMIN_EMAIL;
  if (interactive) {
    inputs.project = await promptLine({ label: "Project name", defaultValue: inputs.project });
    const selectedDefaults = getSetupDefaults({ options: { ...options, project: inputs.project }, env, workspace, githubLogin });
    inputs.domain = await promptLine({ label: "Production hostname", defaultValue: selectedDefaults.domain });
    inputs.repo = await promptLine({ label: "GitHub OWNER/REPO", defaultValue: selectedDefaults.repo });
    inputs.email = await promptLine({ label: "Reply-to email", defaultValue: inputs.email });
    adminEmail = await promptLine({ label: "First administrator email (required for a fresh deployment)", defaultValue: adminEmail });
    inputs.googleClient = await promptLine({ label: "Google OAuth client JSON (optional)", defaultValue: inputs.googleClient });
  }
  const target = validateSetupTarget(inputs);
  report.target = target;
  const reset = projectResourceReset({ workspace, target, env });
  Object.assign(env, reset.env);
  selectSetupEnvironment({ environment: env, destination: "worker-var" });
  const expectedConstants = updateProjectConstants({ content: workspace.constantsContent, target });
  const stripe = inspectStripe({ env });
  printTarget({ target, log });
  if (workspace.packageName !== target.projectName) {
    log("  New project: Analytics stream/property IDs and the local MP secret are reset; collection is off. Apply this project initialization first, then re-enter this product's Analytics inputs and rerun setup for the same project. Even explicitly supplied Analytics inputs are cleared during a project-name change. Remote Worker secrets are never deleted.");
  }

  const cloudflare = await inspectCloudflare({ target, env, run: runCommand });
  if (cloudflare.accountId) {
    env.CLOUDFLARE_ACCOUNT_ID = cloudflare.accountId;
  }
  if (cloudflare.zoneId) {
    env.CLOUDFLARE_ZONE_ID = cloudflare.zoneId;
  }
  env.NEXT_PUBLIC_SITE_URL = `https://${target.hostname}`;
  const integrations = await inspectIntegrations({ target, env, run: runCommand, githubLogin, googleClientFile: inputs.googleClient || undefined });
  Object.assign(env, integrations.env);
  const analytics = inspectSetupAnalytics({ environment: env });
  const { inspectAdministrator } = await import("./admin.ts");
  const administrator = await inspectAdministrator({ email: adminEmail, query: createSetupDatabase({ inspection: cloudflare }), environment: env });
  report.administrator = administratorReport(administrator);
  const configActions = [];
  const configFindings: SetupFinding[] = [];
  if (Object.keys(reset.env).length > 0) {
    configFindings.push(setupFinding({ code: "project.reset" }));
  }
  if (workspace.packageName !== target.projectName || expectedConstants !== workspace.constantsContent) {
    configFindings.push(setupFinding({ code: "project.identity", kind: "automatic" }));
    configActions.push("Project name or declared production identity in package.json#xsaas.projectName / config/constants.ts differs from the selected target. Run setup to synchronize it.");
  }
  for (const [name, value] of Object.entries(selectSetupEnvironment({ environment: env, destination: "worker-var" }))) {
    if ((getSetupDefinition(name).group === "features" || analytics.workerVariableNames.includes(name)) && workspace.wrangler.vars?.[name] !== value) {
      configFindings.push(setupFinding({ code: "project.variable", kind: "automatic", args: { name } }));
      configActions.push(`Synchronize Wrangler variable ${name} by applying setup.`);
    }
  }
  return { target, env, cloudflare, integrations, stripe, administrator, analytics, interactive, configActions, reset, adminEmail, adminPassword, log, configFindings };
}

function setupEnvironment({ workspace, options }: { workspace: ReturnType<typeof readWorkspaceConfig>; options: SetupOptions }) {
  const configuredEnv = { ...workspace.wrangler.vars };
  delete configuredEnv.CLOUDFLARE_ACCOUNT_ID;
  delete configuredEnv.CLOUDFLARE_ZONE_ID;
  const env: Record<string, string | undefined> = { ...configuredEnv, ...workspace.localEnv, ...process.env };
  if (options.stripe !== undefined) {
    env.SETUP_STRIPE = String(options.stripe);
  }
  if (env.SETUP_STRIPE && env.SETUP_STRIPE !== "true" && env.SETUP_STRIPE !== "false") {
    throw new Error("SETUP_STRIPE must be true or false, or unset to infer Stripe setup from existing settings.");
  }
  const adminPassword = env.SETUP_ADMIN_PASSWORD;
  delete env.SETUP_ADMIN_PASSWORD;
  return { env, adminPassword };
}

async function applySetup({ context, report, publish }: { context: Awaited<ReturnType<typeof inspectSetup>>; report: SetupReport; publish: () => void }): Promise<number> {
  const { target, env, integrations, interactive, log } = context;
  let cloudflare = context.cloudflare;
  printSetupPlan(context);
  const inspectedToken = env.CLOUDFLARE_API_TOKEN;
  if (interactive) {
    const confirmation = await promptLine({ label: "Apply this plan? Enter yes", defaultValue: "no" });
    if (confirmation.toLowerCase() !== "yes") {
      log("Setup cancelled before changes.");
      report.status = "cancelled";
      return 0;
    }
    await collectCredentials({ env, log, hasCloudflareSecret: integrations.github.secretNames.includes(`${applicationGithubVariablePrefix(APPLICATION)}CLOUDFLARE_API_TOKEN`) });
  }
  assertPersistentToken({ env });
  if (env.CLOUDFLARE_API_TOKEN !== inspectedToken) {
    cloudflare = await inspectCloudflare({ target, env, run: runCommand });
    printMessages({ messages: cloudflare.messages, log });
  }
  if (!cloudflare.accountId || !cloudflare.zoneId) {
    replaceProviderFindings({ report, prefixes: ["cloudflare.", "queue.", "turnstile.", "email.", "images."], findings: providerFindings({ provider: cloudflare, product: "Cloudflare" }) });
    printManualActions({ actions: cloudflare.manualActions, log });
    return 2;
  }
  env.CLOUDFLARE_ACCOUNT_ID = cloudflare.accountId;
  env.CLOUDFLARE_ZONE_ID = cloudflare.zoneId;
  const resourceChanges = await applyCloudflare({ inspection: cloudflare, target, env, run: runCommand });
  retainChanges({ env, changes: resourceChanges });
  printMessages({ messages: resourceChanges.messages, log });
  replaceProviderFindings({ report, prefixes: ["cloudflare.", "queue.", "turnstile.", "email.", "images."], findings: providerFindings({ provider: resourceChanges, product: "Cloudflare" }) });
  publish();
  if (resourceChanges.wrangler.length === 0) {
    printManualActions({ actions: resourceChanges.manualActions, log });
    report.findings.push(setupFinding({ code: "cloudflare.partial" }));
    log("Resources may be partially prepared. Project bindings and GitHub configuration were not retargeted; rerun setup after resolving the listed prerequisites.");
    return 2;
  }

  saveEnvironment({ ...context.reset.env, ...resourceChanges.env, ...selectSetupEnvironment({ environment: env, destination: "local" }) });
  env.SETUP_REPO = target.repository;
  saveEnvironment({ SETUP_REPO: target.repository });
  const billingChanges = await applyStripe({ target, env, run: runCommand });
  retainChanges({ env, changes: billingChanges });
  printMessages({ messages: billingChanges.messages, log });
  replaceProviderFindings({ report, prefixes: ["stripe."], findings: providerFindings({ provider: billingChanges, product: "Stripe" }) });
  const variableUpdates = Object.entries(selectSetupEnvironment({ environment: env, destination: "worker-var" })).map(([name, value]) => ({ path: ["vars", name], value }));
  writeProjectConfig({ target, updates: [...context.reset.wrangler, ...resourceChanges.wrangler, ...billingChanges.wrangler, ...integrations.wrangler, ...variableUpdates] });
  if (resourceChanges.wrangler.some((update) => update.path.join(".") === "vars.CLOUDFLARE_QUEUE_IDS")) {
    report.findings.push(setupFinding({ code: "queue.metadata", kind: "automatic", status: "complete" }));
  }
  replaceProviderFindings({ report, prefixes: ["project."], findings: [setupFinding({ code: "project.applied", kind: "automatic", status: "complete" })] });
  publish();
  const integrationChanges = await applyIntegrations({ inspection: integrations, target, env, run: runCommand });
  retainChanges({ env, changes: integrationChanges });
  printMessages({ messages: integrationChanges.messages, log });
  replaceProviderFindings({ report, prefixes: ["github.", "google."], findings: providerFindings({ provider: integrationChanges, product: "GitHub/Google" }) });
  publish();
  const changes = [resourceChanges, billingChanges, integrationChanges];
  const manualActions = [...changes.flatMap((change) => change.manualActions), ...context.analytics.manualActions];
  const databaseReady = await finishWorkerConfiguration({ target, env, manualActions, log, findings: report.findings });
  if (databaseReady) {
    report.administrator = { status: "unknown", code: "inspection-failed", needsPassword: false, email: context.adminEmail };
    replaceProviderFindings({ report, prefixes: ["admin."], findings: [setupFinding({ code: "admin.unknown", kind: "manual", args: { code: "inspection-failed" } })] });
    const administratorChanges = await configureAdministrator({ email: context.adminEmail, password: context.adminPassword, interactive, query: createSetupDatabase({ inspection: cloudflare }), log, env });
    retainChanges({ env, changes: administratorChanges });
    printMessages({ messages: administratorChanges.messages, log });
    report.administrator = administratorReport(administratorChanges.administrator);
    replaceProviderFindings({ report, prefixes: ["admin."], findings: [administratorFinding(administratorChanges.administrator)] });
    manualActions.push(...administratorChanges.manualActions);
  } else {
    report.administrator = { status: "unknown", code: "schema-missing", needsPassword: false, email: context.adminEmail };
    replaceProviderFindings({ report, prefixes: ["admin."], findings: [setupFinding({ code: "admin.migrations", kind: "manual" })] });
    manualActions.push("Initial administrator setup is pending successful D1 migrations. Resolve migration diagnostics and rerun setup.");
  }
  if (manualActions.length && !report.findings.some((finding) => finding.kind === "manual" && finding.status === "pending")) {
    report.findings.push(setupFinding({ code: "setup.manual", kind: "manual", args: { product: "setup", count: manualActions.length } }));
  }
  printPreparationResult({ actions: manualActions, log });
  return manualActions.length > 0 ? 2 : 0;
}

async function configureAdministrator({ email, password, interactive, query, log, env }: { email?: string; password?: string; interactive: boolean; query: SetupQueryDatabase; log: SetupLog; env: Record<string, string | undefined> }): Promise<SetupChanges & { administrator: AdministratorInspection }> {
  const { applyAdministrator, inspectAdministrator } = await import("./admin.ts");
  const inspection = await inspectAdministrator({ email, query, environment: env });
  let suppliedPassword = password;
  if (inspection.needsPassword && interactive && !suppliedPassword) {
    log("Create a password for the initial administrator. It is hashed using the application's password hasher and is never saved or synchronized as a provider secret.");
    suppliedPassword = await promptSecret({ label: "Initial administrator password", trim: false });
    if (suppliedPassword) {
      const confirmation = await promptSecret({ label: "Confirm initial administrator password", trim: false });
      if (confirmation !== suppliedPassword) {
        throw new Error("Administrator passwords did not match; no administrator account was created.");
      }
    }
  }
  const changes = await applyAdministrator({ inspection, email, password: suppliedPassword, query, environment: env });
  if (changes.manualActions.length === 0 && inspection.email) {
    changes.env.SETUP_ADMIN_EMAIL = inspection.email;
  }
  return changes;
}

function retainChanges({ env, changes }: { env: Record<string, string | undefined>; changes: SetupChanges }): void {
  Object.assign(env, changes.env);
  saveEnvironment(changes.env);
}

function setupUsesTerminal(options: SetupOptions): boolean {
  if (options.check || options.yes) {
    return false;
  }
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new Error("Without a terminal, use --check to inspect or --yes with explicit inputs to configure the project.");
  }
  return true;
}

async function collectCredentials({ env, hasCloudflareSecret, log }: { env: Record<string, string | undefined>; hasCloudflareSecret: boolean; log: SetupLog }): Promise<void> {
  if (!env.CLOUDFLARE_API_TOKEN && !hasCloudflareSecret) {
    log(describeSetupVariable("CLOUDFLARE_API_TOKEN"));
    const token = await promptSecret({ label: "CLOUDFLARE_API_TOKEN" });
    if (token) {
      env.CLOUDFLARE_API_TOKEN = token;
    }
  }
  await collectStripeCredentials({ env, log });
}

async function collectStripeCredentials({ env, log }: { env: Record<string, string | undefined>; log: SetupLog }): Promise<void> {
  if (APPLICATION.billingCatalog !== true || env.SETUP_STRIPE === "false") {
    return;
  }
  const hasStripeSettings = Object.entries(env).some(([key, value]) => value && (key.startsWith("STRIPE_") || key === "NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY"));
  const configureStripe = env.SETUP_STRIPE === "true" || hasStripeSettings || (await promptLine({ label: "Configure Stripe test billing?", defaultValue: "no" })).toLowerCase() === "yes";
  if (!configureStripe) {
    return;
  }
  env.SETUP_STRIPE = "true";
  log("Stripe test API keys: https://dashboard.stripe.com/test/apikeys — select one test account/environment for both keys. CLI login can prepare resources; the website still needs these application keys.");
  for (const { name, label, prefix } of STRIPE_APPLICATION_KEYS) {
    if (!env[name]) {
      log(`  ${name}: ${describeSetupVariable(name)} Copy "${label}" (${prefix}).`);
      const value = await promptSecret({ label: name });
      if (value) {
        env[name] = value;
      }
    }
  }
}

async function finishWorkerConfiguration({ target, env, manualActions, log, findings }: { target: SetupTarget; env: Record<string, string | undefined>; manualActions: string[]; log: SetupLog; findings: SetupFinding[] }): Promise<boolean> {
  let databaseReady = false;
  const typegen = await runCommand({ command: process.execPath, args: [resolve(APPLICATION.repoRoot, "packages/tooling/src/application/command.mjs"), "--app", APPLICATION.id, "cf-typegen"], env });
  if (typegen.code !== 0) {
    findings.push(setupFinding({ code: "worker.typegen", kind: "manual", args: { name: `pnpm app --app ${APPLICATION.id} cf-typegen` } }));
    manualActions.push(`Binding type generation failed. Run pnpm app --app ${APPLICATION.id} cf-typegen and resolve its diagnostics before deploying.`);
  } else {
    log("  Cloudflare binding types regenerated.");
    findings.push(setupFinding({ code: "worker.applied", kind: "automatic", status: "complete", args: { product: "cf-typegen" } }));
  }
  const config = readWorkspaceConfig();
  const database = config.wrangler.d1_databases?.find((binding) => binding.binding === "D1_DB")?.database_name;
  if (database) {
    const migrations = await runCommand({ command: "pnpm", args: ["exec", "wrangler", "d1", "migrations", "apply", database, "--remote", "--config", APPLICATION.wranglerConfigPath], env });
    if (migrations.code !== 0) {
      findings.push(setupFinding({ code: "worker.migrations", kind: "manual" }));
      manualActions.push(`D1 migrations were not confirmed for ${database}. From apps/${APPLICATION.id}/host, inspect pnpm exec wrangler d1 migrations list ${database} --remote --config wrangler.jsonc before retrying.`);
    } else {
      databaseReady = true;
      log(`  D1 migrations applied: ${database}.`);
      findings.push(setupFinding({ code: "worker.applied", kind: "automatic", status: "complete", args: { product: "D1 migrations" } }));
    }
  }
  const secrets = selectSetupEnvironment({ environment: env, destination: "worker-secret" });
  if (Object.keys(secrets).length > 0) {
    const result = await runCommand({ command: "pnpm", args: ["exec", "wrangler", "secret", "bulk", "--name", target.projectName, "--config", APPLICATION.wranglerConfigPath], input: JSON.stringify(secrets), env });
    if (result.code !== 0) {
      findings.push(setupFinding({ code: "worker.secrets", kind: "manual" }));
      manualActions.push("Worker secret synchronization was not confirmed. Inspect the target Worker's secret names and rerun setup; secret values were not logged.");
    } else {
      log(`  Worker secrets synchronized: ${Object.keys(secrets).join(", ")}.`);
      findings.push(setupFinding({ code: "worker.applied", kind: "automatic", status: "complete", args: { product: "Worker secrets" } }));
    }
  }
  return databaseReady;
}

function saveEnvironment(values: Record<string, string>): void {
  if (Object.keys(values).length > 0) {
    upsertEnvVars({ filePath: resolve(PROJECT_ROOT, ".env"), entries: Object.entries(values) });
  }
}

function assertPersistentToken({ env }: { env: Record<string, string | undefined> }): void {
  const token = env.CLOUDFLARE_API_TOKEN;
  if (token && (token.includes(".") || /[\r\n]/.test(token))) {
    throw new Error("CLOUDFLARE_API_TOKEN must be a durable API token, not a Wrangler OAuth/JWT session. Create it at https://dash.cloudflare.com/profile/api-tokens.");
  }
}
