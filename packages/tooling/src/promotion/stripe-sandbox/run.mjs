/** @aiPurpose Coordinate opt-in isolated Sandbox preparation, browser observation and ordered finalization. */
import { mkdtemp, mkdir, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { resolve } from "node:path";
import { resolveApplicationContext } from "../../application/context.mjs";
import { applicationEnvironment } from "../../application/launcher.mjs";
import { sandboxChildInputs } from "./child-inputs.mjs";
import { parseEnv } from "node:util";
import { isIsolatedSandboxProjectRoot, isSandboxPathInside as isInside } from "./isolation/paths.mjs";
import { installSandboxRenewalFixture, cleanupSandboxRenewalFixture } from "./subscription-renewal/integration/lifecycle.mjs";
import {
  createStripeSandboxClient,
  STRIPE_SANDBOX_API_VERSION,
  verifyProviderPrice,
} from "./manifest.mjs";

import { startStripeListener, runCaptured, installSignalHandlers, stopChild, baseChildEnvironment } from "./run-process.mjs";
import { attemptProviderCleanup } from "./run-cleanup.mjs";
import { writeObservedPaymentEvidence, startLiveListenerEvidence, writeListenerEvidence, fail } from "./run-evidence.mjs";

const application = resolveApplicationContext();
const PROJECT_ROOT = application.repoRoot;

function selectedProject(projectRoot) {
  return resolveApplicationContext({ app: application.id, root: projectRoot });
}

function help() {
  process.stdout.write("Run one explicit real-Stripe-test-account promotion Checkout case.\n");
  process.stdout.write("Usage: node packages/tooling/src/promotion/stripe-sandbox/run.mjs --project-dir DIR --run-id ID --kind one_time|subscription --account-id acct_ID --price-id price_ID --credentials-file FILE\n");
  process.stdout.write("Requires PROMOTION_STRIPE_SANDBOX_OPT_IN=1. DIR must be the existing isolated project under /tmp.\n");
  process.stdout.write("See docs/promotion/verification/stripe-sandbox.md for the run and evidence matrix.\n");
}

async function main() {
  const options = parseOptions({ argv: process.argv.slice(2) });
  if (options.help) {
    help();
    return;
  }
  requireOptIn();
  const { referralEnabled, renewalEnabled, limitsEnabled, recoveryExperiment } = readSandboxJourneyMode({ kind: options.kind });
  const projectRoot = await assertIsolatedProjectRoot({ path: options.projectDir });
  process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT = options.accountId;
  const credentials = await readCredentials({ path: options.credentialsFile, sourceRoot: PROJECT_ROOT });
  const stripe = createStripeSandboxClient({ secretKey: credentials.secretKey, expectedAccountId: options.accountId });
  const providerPrice = await verifyProviderPrice({ stripe, expectedAccountId: options.accountId, priceId: options.priceId });
  const interval = getSelectedInterval({ kind: options.kind, providerPrice });
  if (renewalEnabled && interval !== "month") {
    fail({ code: "renewal_requires_monthly_price" });
  }

  const artifactsDir = await mkdtemp(resolve(tmpdir(), `promotion-stripe-sandbox-${options.runId}-`));
  await mkdir(artifactsDir, { recursive: true, mode: 0o700 });
  const browserInputPath = resolve(artifactsDir, "browser-input.json");
  const browserReceiptPath = resolve(artifactsDir, "browser-receipt.json");
  const eventEvidencePath = resolve(artifactsDir, "event-evidence.json");
  const listenerEvidencePath = resolve(artifactsDir, "stripe-listener.evidence.json");
  const runtimeEnvPath = resolve(artifactsDir, "runtime.env");
  const baseUrl = getBaseUrl({ configured: process.env.E2E_BASE_URL });
  let renewalFixture;
  let fixturePrepared = false;
  let listener;
  let listenerEvidenceWritten = false;
  let stopLiveEvidence;
  let evidenceInspectionComplete = false;
  const providerCleanup = { attempted: false, error: null };
  let runExitCode = 1;
  let finalError;

  installSignalHandlers();
  try {
    const fixtureResult = await runFixtureCommand({
      projectRoot,
      mode: "prepare",
      kind: options.kind,
      runId: options.runId,
      accountId: options.accountId,
      priceId: options.priceId,
      inputPath: browserInputPath,
      secretKey: credentials.secretKey,
    });
    if (fixtureResult !== 0) {
      fail({ code: "catalog_fixture_prepare_failed" });
    }
    fixturePrepared = true;
    const input = JSON.parse(await readFile(browserInputPath, "utf8"));
    assertPreparedFixture({ input, options, interval });

    renewalFixture = await prepareRenewalOverlay({ renewalEnabled, projectRoot, options, artifactsDir });
    listener = await startStripeListener({ cwd: PROJECT_ROOT, secretKey: credentials.secretKey, forwardTo: `${baseUrl}/api/stripe/webhook` });
    stopLiveEvidence = startJourneyListenerEvidence({ referralEnabled, limitsEnabled, listenerEvidencePath, listener, options });
    const browserResult = await runSandboxBrowser({
      projectRoot, options, credentials, listener, renewalFixture, referralEnabled, renewalEnabled, limitsEnabled, recoveryExperiment, artifactsDir,
      runtimeEnvPath, browserInputPath, browserReceiptPath, eventEvidencePath, listenerEvidencePath, baseUrl,
    });
    const { runtimeEnv } = browserResult;
    runExitCode = browserResult.runExitCode;
    finalError = browserResult.error;

    await stopLiveEvidence?.();
    stopLiveEvidence = undefined;
    await stopChild(listener.process);
    await writeListenerEvidence({ path: listenerEvidencePath, listener, runId: options.runId, accountId: options.accountId });
    listenerEvidenceWritten = true;

    const inspection = await inspectPaymentEvidence({
      projectRoot,
      input,
      listener,
      secretKey: credentials.secretKey,
      paymentPath: `${browserReceiptPath}.payment.json`,
      eventEvidencePath,
      listenerEvidencePath,
      runtimeEnv,
      runExitCode,
      secrets: [credentials.secretKey, credentials.publishableKey, listener.webhookSecret],
    });
    evidenceInspectionComplete = inspection.completed;
    if (inspection.error) {
      runExitCode = 1;
      finalError = combineErrors({ primary: finalError, secondary: inspection.error });
    }
    if (evidenceInspectionComplete) {
      await retainPrimaryOutcome({ artifactsDir, runId: options.runId, runExitCode, finalError,
        secrets: sandboxSecrets({ credentials, listener, renewalFixture }) });
      await attemptProviderCleanup({
        state: providerCleanup,
        stripe,
        browserReceiptPath,
        runId: options.runId,
        accountId: options.accountId,
        kind: options.kind,
        priceId: options.priceId,
        path: resolve(artifactsDir, "provider-cleanup.receipt.json"),
      });
    }
    if (providerCleanup.error) {
      runExitCode = 1;
    }
  } catch (error) {
    finalError = combineErrors({ primary: finalError, secondary: error });
  } finally {
    await stopLiveEvidence?.().catch((error) => {
      finalError = combineErrors({ primary: finalError, secondary: error });
    });
    await stopChild(listener?.process).catch((error) => {
      finalError = combineErrors({ primary: finalError, secondary: error });
    });
    if (listener && !listenerEvidenceWritten) {
      await writeListenerEvidence({ path: listenerEvidencePath, listener, runId: options.runId, accountId: options.accountId })
        .catch((error) => { finalError = combineErrors({ primary: finalError, secondary: error }); });
    }
    await retainPrimaryOutcome({ artifactsDir, runId: options.runId, runExitCode, finalError,
      secrets: sandboxSecrets({ credentials, listener, renewalFixture }) })
      .catch((error) => { finalError = combineErrors({ primary: finalError, secondary: error }); });
    await attemptProviderCleanup({
      state: providerCleanup,
      stripe,
      browserReceiptPath,
      runId: options.runId,
      accountId: options.accountId,
      kind: options.kind,
      priceId: options.priceId,
      path: resolve(artifactsDir, "provider-cleanup.receipt.json"),
    });
    if (providerCleanup.error) {
      runExitCode = 1;
    }
    if (fixturePrepared) {
      finalError = combineErrors({ primary: finalError,
        secondary: await cleanupCatalogFixture({ projectRoot, options, credentials }) });
    }
    if (renewalFixture) {
      await cleanupSandboxRenewalFixture({ projectRoot: selectedProject(projectRoot).hostRoot, authorityPath: renewalFixture.authorityPath,
        runId: options.runId, accountId: options.accountId }).catch((error) => {
        finalError = combineErrors({ primary: finalError, secondary: error });
      });
    }
    await rm(runtimeEnvPath, { force: true }).catch(() => {});
  }

  process.stdout.write(`Evidence directory: ${artifactsDir}\n`);
  finalError = combineErrors({ primary: finalError, secondary: providerCleanup.error });
  if (finalError) {
    throw finalError;
  }
  process.exitCode = runExitCode;
}

function startJourneyListenerEvidence({ referralEnabled, limitsEnabled, listenerEvidencePath, listener, options }) {
  if (referralEnabled || limitsEnabled) {
    return startLiveListenerEvidence({ path: listenerEvidencePath + ".live.json", listener,
      runId: options.runId, accountId: options.accountId });
  }
}

async function prepareRenewalOverlay({ renewalEnabled, projectRoot, options, artifactsDir }) {
  if (renewalEnabled) {
    return installSandboxRenewalFixture({ projectRoot: selectedProject(projectRoot).hostRoot, sourceRoot: PROJECT_ROOT, runId: options.runId, accountId: options.accountId,
      authorityPath: resolve(artifactsDir, "p2-overlay.private.json") });
  }
}

function assertPreparedFixture({ input, options, interval }) {
  if (input.apiVersion !== STRIPE_SANDBOX_API_VERSION || input.accountId !== options.accountId
    || input.product.kind !== options.kind || input.product.priceId !== options.priceId
    || input.product.interval !== interval) {
    fail({ code: "catalog_fixture_scope_mismatch" });
  }
}

async function cleanupCatalogFixture({ projectRoot, options, credentials }) {
  try {
    const cleanupResult = await runFixtureCommand({
      projectRoot,
      mode: "cleanup",
      kind: options.kind,
      runId: options.runId,
      accountId: options.accountId,
      secretKey: credentials.secretKey,
    });
    if (cleanupResult !== 0) {
      return Object.assign(new Error("catalog_fixture_cleanup_failed"), { code: "catalog_fixture_cleanup_failed" });
    }
  } catch (error) {
    return error;
  }
}

function readSandboxJourneyMode({ kind }) {
  const referralEnabled = process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1";
  const renewalEnabled = process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1";
  if (renewalEnabled && (!referralEnabled || kind !== "subscription")) {
    fail({ code: "renewal_requires_original_monthly_referral_purchase" });
  }
  if (referralEnabled && !renewalEnabled && kind !== "one_time") {
    fail({ code: "referral_requires_original_one_time_purchase" });
  }
  const limitsEnabled = process.env.PROMOTION_STRIPE_SANDBOX_LIMITS === "1";
  if (limitsEnabled && (referralEnabled || renewalEnabled || kind !== "one_time")) {
    fail({ code: "limits_requires_exclusive_one_time_purchase" });
  }
  const recoveryExperiment = process.env.PROMOTION_STRIPE_SANDBOX_INVOICE_RECOVERY ?? "";
  if (recoveryExperiment && (!["decline", "authentication"].includes(recoveryExperiment) || !renewalEnabled)) {
    fail({ code: "invoice_recovery_requires_original_accepted_monthly_renewal" });
  }
  return { referralEnabled, renewalEnabled, limitsEnabled, recoveryExperiment };
}

async function runSandboxBrowser({
  projectRoot, options, credentials, listener, renewalFixture, referralEnabled, renewalEnabled, limitsEnabled, recoveryExperiment, artifactsDir,
  runtimeEnvPath, browserInputPath, browserReceiptPath, eventEvidencePath, listenerEvidencePath, baseUrl,
}) {
  const sampleEnv = await readSafeDefaults({ projectRoot });
  const runtimeEnv = {
    ...sampleEnv,
    APP_TEST_MODE: "true",
    FEATURE_PROMOTION_ADMISSIONS_ENABLED: "true",
    PROMOTION_STRIPE_SANDBOX_REFERRAL: referralEnabled ? "1" : "0",
    PROMOTION_STRIPE_SANDBOX_RENEWAL: renewalEnabled ? "1" : "0",
    PROMOTION_STRIPE_SANDBOX_INVOICE_RECOVERY: recoveryExperiment,
    PROMOTION_STRIPE_SANDBOX_LIMITS: limitsEnabled ? "1" : "0",
    ...(renewalFixture ? { PROMOTION_STRIPE_SANDBOX_RENEWAL_AUTHORITY: renewalFixture.authorityPath,
      PROMOTION_STRIPE_SANDBOX_RUN_ID: options.runId } : {}),
    STRIPE_SECRET_KEY: credentials.secretKey,
    STRIPE_WEBHOOK_SECRET: listener.webhookSecret,
    NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: credentials.publishableKey,
    PROMOTION_STRIPE_SANDBOX_OPT_IN: "1",
    PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT: options.accountId,
    PROMOTION_STRIPE_SANDBOX_BROWSER_INPUT: browserInputPath,
    PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT: browserReceiptPath,
    PROMOTION_STRIPE_SANDBOX_EVENT_EVIDENCE: eventEvidencePath,
    PROMOTION_STRIPE_SANDBOX_LISTENER_EVIDENCE: listenerEvidencePath,
    E2E_BASE_URL: baseUrl,
  };
  await writePrivateEnvFile({ path: runtimeEnvPath, value: runtimeEnv });

  const e2e = await runCaptured({
    command: "pnpm",
    args: ["exec", "vitest", "run", "--config", "vitest.e2e.config.ts", resolve(selectedProject(projectRoot).appRoot, "tests/e2e/promotion-sandbox.test.ts"),
      "--fileParallelism=false", "--maxWorkers=1"],
    cwd: projectRoot,
    env: {
      ...applicationEnvironment({ context: selectedProject(projectRoot), env: baseChildEnvironment() }),
      ...runtimeEnv,
      PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE: runtimeEnvPath,
      NODE_ENV: "production",
    },
  });
  const secrets = sandboxSecrets({ credentials, listener, renewalFixture });
  printSanitized({ output: e2e.stdout, secrets });
  if (e2e.stderr) {
    printSanitized({ output: e2e.stderr, secrets, stream: "stderr" });
  }
  await writeFile(resolve(artifactsDir, "browser-output.log"), sanitizeOutput({
    output: e2e.stdout + "\n" + e2e.stderr, secrets }), { mode: 0o600 });
  const runExitCode = e2e.exitCode === 0 ? 0 : 1;
  let error;
  if (e2e.exitCode !== 0) {
    error = Object.assign(new Error("sandbox_e2e_failed"), { code: "sandbox_e2e_failed" });
  }
  return { runtimeEnv, runExitCode, error };
}

function sandboxSecrets({ credentials, listener, renewalFixture }) {
  return [credentials.secretKey, credentials.publishableKey, listener?.webhookSecret ?? "",
    ...(renewalFixture ? [renewalFixture.authority.capability] : [])];
}

function parseOptions({ argv }) {
  if (argv.length === 1 && ["--help", "-h"].includes(argv[0])) {
    return { help: true };
  }
  const values = {};
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    const value = argv[index + 1];
    if (!flag?.startsWith("--") || !value || value.startsWith("--") || values[flag]) {
      fail({ code: "invalid_command_arguments" });
    }
    values[flag] = value;
    index += 1;
  }
  const allowed = ["--project-dir", "--run-id", "--kind", "--account-id", "--price-id", "--credentials-file"];
  if (Object.keys(values).some((flag) => !allowed.includes(flag)) || allowed.some((flag) => !values[flag])) {
    fail({ code: "required_command_argument_missing" });
  }
  if (!/^[a-z0-9][a-z0-9-]{0,40}$/.test(values["--run-id"])) {
    fail({ code: "run_id_invalid" });
  }
  if (values["--kind"] !== "one_time" && values["--kind"] !== "subscription") {
    fail({ code: "product_kind_invalid" });
  }
  if (!/^acct_[A-Za-z0-9]+$/.test(values["--account-id"]) || !/^price_[A-Za-z0-9]+$/.test(values["--price-id"])) {
    fail({ code: "provider_identity_invalid" });
  }
  return {
    projectDir: values["--project-dir"],
    runId: values["--run-id"],
    kind: values["--kind"],
    accountId: values["--account-id"],
    priceId: values["--price-id"],
    credentialsFile: values["--credentials-file"],
  };
}

async function assertIsolatedProjectRoot({ path }) {
  let projectRoot;
  try {
    projectRoot = await realpath(path);
  } catch {
    fail({ code: "isolated_project_dir_unavailable" });
  }
  if (!await isIsolatedSandboxProjectRoot({ projectRoot, sourceRoot: PROJECT_ROOT })
    || !isInside({ parent: projectRoot, child: resolve(projectRoot, "package.json") })) {
    fail({ code: "runner_requires_fresh_external_tmp_copy" });
  }
  try {
    await Promise.all([
      readFile(resolve(projectRoot, "package.json")),
      readFile(resolve(selectedProject(projectRoot).appRoot, "tests/e2e/promotion-sandbox.test.ts")),
      readFile(resolve(projectRoot, "vitest.e2e.config.ts")),
    ]);
  } catch {
    fail({ code: "isolated_project_copy_incomplete" });
  }
  return projectRoot;
}

async function readCredentials({ path, sourceRoot }) {
  const credentialsPath = resolve(sourceRoot, path);
  let parsed;
  try {
    parsed = parseEnv(await readFile(credentialsPath, "utf8"));
  } catch {
    fail({ code: "credentials_file_unreadable" });
  }
  if (typeof parsed.STRIPE_SECRET_KEY !== "string" || !parsed.STRIPE_SECRET_KEY.startsWith("sk_test_")
    || typeof parsed.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY !== "string" || !parsed.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY.startsWith("pk_test_")) {
    fail({ code: "test_credentials_required" });
  }
  return { secretKey: parsed.STRIPE_SECRET_KEY, publishableKey: parsed.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY };
}

async function readSafeDefaults({ projectRoot }) {
  try {
    return parseEnv(await readFile(selectedProject(projectRoot).envExamplePath, "utf8"));
  } catch {
    fail({ code: "environment_defaults_unreadable" });
  }
}

function getBaseUrl({ configured }) {
  let url;
  try {
    url = new URL(configured ?? "http://127.0.0.1:18882");
  } catch {
    fail({ code: "e2e_base_url_invalid" });
  }
  if (url.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname)
    || url.pathname !== "/" || url.search || url.hash || url.username || url.password) {
    fail({ code: "e2e_base_url_must_be_loopback" });
  }
  return url.origin;
}

function getSelectedInterval({ kind, providerPrice }) {
  if (kind === "one_time") {
    if (providerPrice.interval !== null || providerPrice.amountMinor !== 500 || providerPrice.currency !== "usd") {
      fail({ code: "price_kind_or_rounding_fixture_mismatch" });
    }
    return null;
  }
  if (providerPrice.interval !== "month" && providerPrice.interval !== "year") {
    fail({ code: "price_kind_or_rounding_fixture_mismatch" });
  }
  return providerPrice.interval;
}

async function runFixtureCommand({ projectRoot, mode, kind, runId, accountId, priceId, inputPath, secretKey }) {
  const args = [sandboxChildInputs({ root: PROJECT_ROOT }).catalog, "--mode", mode,
    "--kind", kind, "--isolation-dir", projectRoot, "--source-root", PROJECT_ROOT, "--run-id", runId];
  if (priceId) {
    args.push("--price-id", priceId, "--input-file", inputPath);
  }
  const result = await runCaptured({
    command: process.execPath,
    args,
    cwd: PROJECT_ROOT,
    env: {
      ...applicationEnvironment({ context: selectedProject(projectRoot), env: baseChildEnvironment() }),
      PROMOTION_STRIPE_SANDBOX_OPT_IN: "1",
      PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT: accountId,
      STRIPE_SECRET_KEY: secretKey,
    },
  });
  return result.exitCode;
}

async function inspectPaymentEvidence({ projectRoot, input, listener, secretKey, paymentPath, eventEvidencePath, listenerEvidencePath, runtimeEnv, runExitCode, secrets }) {
  if (!(await pathExists({ path: paymentPath }))) {
    if (runExitCode === 0) {
      fail({ code: "payment_observation_missing" });
    }
    return { completed: false, error: null };
  }
  await writeObservedPaymentEvidence({ input, listener, paymentPath, eventEvidencePath });
  const inspection = await runCaptured({
    command: process.execPath,
    args: [sandboxChildInputs({ root: projectRoot }).inspect],
    cwd: projectRoot,
    env: {
      ...applicationEnvironment({ context: selectedProject(projectRoot), env: baseChildEnvironment() }),
      ...runtimeEnv,
      STRIPE_SECRET_KEY: secretKey,
      PROMOTION_STRIPE_SANDBOX_EVENT_EVIDENCE: eventEvidencePath,
      PROMOTION_STRIPE_SANDBOX_LISTENER_EVIDENCE: listenerEvidencePath,
    },
  });
  printSanitized({ output: inspection.stdout, secrets });
  if (inspection.stderr) {
    printSanitized({ output: inspection.stderr, secrets, stream: "stderr" });
  }
  return {
    completed: true,
    error: inspection.exitCode === 0
      ? null
      : Object.assign(new Error("provider_event_inspection_failed"), { code: "provider_event_inspection_failed" }),
  };
}

function combineErrors({ primary, secondary }) {
  if (!primary) {
    return secondary;
  }
  if (!secondary) {
    return primary;
  }
  return Object.assign(new AggregateError([primary, secondary], "stripe_sandbox_finalization_failed"), {
    code: "stripe_sandbox_finalization_failed",
  });
}

async function writePrivateEnvFile({ path, value }) {
  const lines = Object.entries(value).map(([name, entry]) => `${name}=${JSON.stringify(entry)}`);
  try {
    await writeFile(path, `${lines.join("\n")}\n`, { encoding: "utf8", mode: 0o600, flag: "wx" });
  } catch {
    fail({ code: "runtime_env_write_failed" });
  }
}

async function retainPrimaryOutcome({ artifactsDir, runId, runExitCode, finalError, secrets }) {
  try {
    await writeFile(resolve(artifactsDir, "primary-outcome.json"), JSON.stringify({ runId, exitCode: runExitCode,
      error: sanitizeOutput({ output: finalError?.stack ?? "", secrets }), kind: "before_cleanup" }) + "\n",
    { mode: 0o600, flag: "wx" });
  } catch (error) {
    if (error.code !== "EEXIST") {
      throw error;
    }
  }
}

function printSanitized({ output, secrets, stream = "stdout" }) {
  (stream === "stderr" ? process.stderr : process.stdout).write(sanitizeOutput({ output, secrets }));
}

function sanitizeOutput({ output, secrets }) {
  let sanitized = output || "";
  for (const secret of secrets.filter(Boolean)) {
    sanitized = sanitized.replaceAll(secret, "[redacted]");
  }
  return sanitized.replace(/\b(?:sk|pk|rk)_(?:test|live)_[A-Za-z0-9]+\b/g, "[redacted]")
    .replace(/\bwhsec_[A-Za-z0-9]+\b/g, "[redacted]");
}

async function pathExists({ path }) {
  try {
    await readFile(path);
    return true;
  } catch {
    return false;
  }
}

function requireOptIn() {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1") {
    fail({ code: "sandbox_opt_in_required" });
  }
}

main().catch((error) => {
  process.stderr.write(`${typeof error?.code === "string" ? error.code : "stripe_sandbox_run_failed"}\n`);
  process.exitCode ||= 1;
});
