/** @aiPurpose Run one isolated two-build original Checkout recovery journey with retained evidence and exact cleanup. */
import { spawn, type ChildProcess } from "node:child_process";
import { checkoutRecoveryPlan } from "./phase-plan.mjs";
import { mkdtemp, readFile, realpath, rm, writeFile, appendFile, lstat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { setTimeout as delay } from "node:timers/promises";
import { resolveApplicationContext } from "../../../../application/context.mjs";
import { isIsolatedSandboxProjectRoot } from "../../isolation/paths.mjs";
import { CHECKOUT_RECOVERY_CAPABILITY_HEADER, CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID, CHECKOUT_RECOVERY_SETUP_PATH } from "../authority.ts";
import type { SandboxCheckoutSetupResult } from "../contracts";
import { executeCheckoutRecovery, sanitizeCheckoutOutput, serializeCheckoutReceipt, selectCheckoutProviderEnvironment, type CheckoutBootstrapReceipt } from "./lifecycle.ts";
import { installCheckoutExecutionFixture, removeCheckoutExecutionFixture, type CheckoutExecutionFixture } from "./fixture.ts";
import { checkoutPreviewListening, loadCheckoutTargetEnvironment } from "./phase.ts";

const sourceApplication = resolveApplicationContext();
const sourceRoot = sourceApplication.repoRoot;
const accountId = CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID;
const priceId = "price_1UVy11LcluBJMvIOVMdPKP6v";
const outputLimit = 8_000_000;
const readinessMs = 45_000;
const setupMs = 30_000;

async function main() {
  const { values } = parseArgs({ options: {
    help: { type: "boolean", short: "h" }, "project-dir": { type: "string" }, "run-id": { type: "string" },
    "credentials-file": { type: "string" }, "base-url": { type: "string" },
  }, strict: true, allowPositionals: false });
  if (values.help) {
    process.stdout.write("Run one original real-Sandbox Checkout result-loss and staff-recovery case; no payment.\n"
      + "Usage: node packages/tooling/src/application/command.mjs --app <id> stripe:checkout-recovery --project-dir /tmp/ISOLATED --run-id ID --credentials-file FILE --base-url http://127.0.0.1:PORT\n"
      + "Requires PROMOTION_STRIPE_SANDBOX_OPT_IN=1 and separately applied Vite activation. See integration/README.md.\n");
    return;
  }
  check(process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN === "1", "explicit_opt_in_required");
  check(values["project-dir"] && values["run-id"] && values["credentials-file"] && values["base-url"], "arguments_required");
  const runId = values["run-id"];
  check(/^[a-z0-9][a-z0-9-]{0,40}$/.test(runId), "invalid_run_id");
  const projectRoot = await realpath(values["project-dir"]);
  check(await isIsolatedSandboxProjectRoot({ projectRoot, sourceRoot }), "isolated_project");
  const application = resolveApplicationContext({ app: sourceApplication.id, root: projectRoot });
  const inputs = checkoutRecoveryPlan({ sourceApplication, targetApplication: application });
  const applicationEnvironment = await loadCheckoutTargetEnvironment({ application });
  for (const path of [application.outputRoot, application.cacheRoot, join(application.hostRoot, ".wrangler"), join(projectRoot, ".git")]) {
    const state = await lstat(path).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return null;
      }
      throw error;
    });
    check(!state?.isSymbolicLink(), "borrowed_project_output");
  }
  check(!await lstat(join(application.cacheRoot, "e2e/wrangler-state")).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  }), "fresh_bootstrap_state_required");
  const base = new URL(values["base-url"]);
  check(base.protocol === "http:" && ["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)
    && base.port && base.pathname === "/" && !base.search && !base.hash && !base.username && !base.password, "loopback_origin_required");
  check(!await checkoutPreviewListening({ url: base }), "port_already_owned");
  const credentials = parseEnv(await readFile(resolve(values["credentials-file"]), "utf8"));
  const providerEnvironment = selectCheckoutProviderEnvironment({ credentials });
  const secrets = [providerEnvironment.STRIPE_SECRET_KEY, providerEnvironment.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY,
    providerEnvironment.STRIPE_WEBHOOK_SECRET];
  const artifacts = await mkdtemp(join(tmpdir(), `promotion-checkout-recovery-${runId}-`));
  const runtimePath = join(artifacts, "runtime.private.env");
  const authorityPath = join(artifacts, "authority.private.json");
  const inputPath = join(artifacts, "catalog-input.json");
  const bootstrapPath = join(artifacts, "bootstrap.json");
  const setupPath = join(artifacts, "setup.json");
  const bootstrapProcessPath = join(artifacts, "bootstrap-process.json");
  const journeyPath = join(artifacts, "journey.private-result.json");
  let fixture: CheckoutExecutionFixture | undefined;
  let bootstrap: CheckoutBootstrapReceipt;
  let catalogPrepared = false;
  let bootstrapStopped = false;
  const children = new Set<ChildProcess>();
  const pendingLogs = new Set<Promise<void>>();
  const safeEnv = Object.fromEntries(["PATH", "HOME", "TMPDIR", "TMP", "TEMP", "SHELL", "LANG", "LC_ALL", "CI", "PNPM_HOME", "COREPACK_HOME"]
    .flatMap((key) => process.env[key] === undefined ? [] : [[key, process.env[key]]]));
  const env = { ...safeEnv, ...parseEnv(await readFile(application.envExamplePath, "utf8")),
    APP_TEST_MODE: "true", FEATURE_PROMOTION_ADMISSIONS_ENABLED: "true", ...providerEnvironment,
    PROMOTION_STRIPE_SANDBOX_OPT_IN: "1", PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT: accountId,
    PROMOTION_STRIPE_SANDBOX_RUN_ID: runId, E2E_BASE_URL: base.origin, NEXT_PUBLIC_SITE_URL: base.origin,
    PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE: runtimePath, PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT: bootstrapPath,
    PROMOTION_CHECKOUT_BOOTSTRAP_PROCESS_FILE: bootstrapProcessPath,
    PROMOTION_CHECKOUT_SETUP_RECEIPT: setupPath, PROMOTION_CHECKOUT_JOURNEY_RECEIPT: journeyPath,
    CLOUDFLARE_VITE_FORCE_LOCAL: "true", NODE_ENV: "production", WRANGLER_SEND_METRICS: "false",
    PROMOTION_STRIPE_SANDBOX_REFERRAL: "0", PROMOTION_STRIPE_SANDBOX_RENEWAL: "0", PROMOTION_STRIPE_SANDBOX_LIMITS: "0",
  };
  function scrub(output: string) {
    return sanitizeCheckoutOutput({ output, secrets });
  }
  async function retain({ name, value }: { name: string; value: unknown }) {
    await writeFile(join(artifacts, name + ".json"), serializeCheckoutReceipt({ value, secrets }) + "\n", { mode: 0o600 });
  }
  function childEnvironment(extra: Record<string, string>) {
    const childEnv = { ...process.env };
    Object.assign(childEnv, env, extra);
    for (const key of Object.keys(childEnv)) {
      if (!Object.hasOwn(env, key) && !Object.hasOwn(extra, key)) {
        delete childEnv[key];
      }
    }
    return applicationEnvironment({ context: application, env: childEnv });
  }
  let interruptedRun = false;
  function child({ args, command = "pnpm", phase, extra = {} }: { args: string[]; command?: string; phase: string; extra?: Record<string, string> }) {
    check(!interruptedRun || phase === "catalog-cleanup" || phase === "standalone-cleanup" || phase === "original-provider-get", "interrupted");
    const processChild = spawn(command, args, { cwd: projectRoot, detached: true, env: childEnvironment(extra), stdio: ["ignore", "pipe", "pipe"] });
    children.add(processChild);
    const timeoutMs = phase === "wrapper-preview" ? 900_000 : 600_000;
    const timeout = setTimeout(() => signal(processChild, "SIGTERM"), timeoutMs);
    const hardTimeout = setTimeout(() => signal(processChild, "SIGKILL"), timeoutMs + 5_000);
    let output = "";
    for (const stream of [processChild.stdout, processChild.stderr]) {
      stream?.on("data", (chunk: Buffer) => {
        output += chunk.toString();
        if (output.length > outputLimit) {
          signal(processChild, "SIGTERM");
        }
      });
    }
    const completed = new Promise<void>((resolveChild, rejectChild) => {
      processChild.once("error", () => rejectChild(new Error("checkout_execution:child_start_failed")));
      processChild.once("close", (code) => {
        clearTimeout(timeout);
        clearTimeout(hardTimeout);
        children.delete(processChild);
        const write = writeFile(join(artifacts, phase + ".log"), scrub(output.slice(0, outputLimit)), { mode: 0o600 });
        pendingLogs.add(write);
        void write.then(() => {
          pendingLogs.delete(write);
          if (code === 0) {
            resolveChild();
          } else {
            rejectChild(new Error("checkout_execution:child_failed"));
          }
        }, rejectChild);
      });
    });
    // Preview lives across phases; its completion is checked by readiness/stop, never an unhandled rejection.
    void completed.catch(() => {});
    return { processChild, completed, output: () => output };
  }
  async function command({ args, phase, executable = "pnpm", extra = {} }: { args: string[]; phase: string; executable?: string; extra?: Record<string, string> }) {
    const owned = child({ args, command: executable, phase, extra });
    await owned.completed;
  }
  async function stopOwned() {
    const saved = await readFile(bootstrapProcessPath, "utf8").then((raw) => JSON.parse(raw)).catch(() => null);
    if (saved && !bootstrapStopped) {
      check(saved.runId === runId && saved.projectRoot === projectRoot && saved.baseUrl === base.origin
        && Number.isSafeInteger(saved.pid) && saved.pid > 1, "bootstrap_process_ownership");
      try {
        process.kill(-saved.pid, "SIGTERM");
      } catch (error) {
        check((error as NodeJS.ErrnoException).code === "ESRCH", "bootstrap_stop_failed");
      }
    }
    for (const owned of children) {
      signal(owned, "SIGTERM");
    }
    const deadline = Date.now() + 10_000;
    while ([...children].some((owned) => owned.exitCode === null && owned.signalCode === null) && Date.now() < deadline) {
      await delay(50);
    }
    for (const owned of children) {
      signal(owned, "SIGKILL");
    }
    await waitIdle(base);
    const writes = await Promise.allSettled([...pendingLogs]);
    check(writes.every((write) => write.status === "fulfilled"), "process_log_retention_failed");
  }
  const interrupted = () => {
    interruptedRun = true;
    for (const owned of children) {
      signal(owned, "SIGTERM");
    }
  };
  process.once("SIGINT", interrupted);
  process.once("SIGTERM", interrupted);
  const result = await executeCheckoutRecovery({
    async bootstrap() {
      await writeFile(runtimePath, Object.entries(env).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n") + "\n", { mode: 0o600, flag: "wx" });
      await command({ executable: inputs.catalog.command, phase: "catalog-prepare", args: [...inputs.catalog.args,
        "--mode", "prepare", "--kind", "one_time", "--isolation-dir", projectRoot, "--source-root", sourceRoot,
        "--run-id", runId, "--price-id", priceId, "--input-file", inputPath] });
      catalogPrepared = true;
      await command({ executable: inputs.bootstrap.command, phase: "bootstrap-browser", extra: { PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "bootstrap" },
        args: inputs.bootstrap.args });
      // Existing global teardown sends the owned Wrangler group SIGTERM; wait for its listener to actually disappear.
      await waitIdle(base);
      bootstrapStopped = true;
      await writeFile(join(artifacts, "bootstrap-preview.log"), scrub(await readFile(join(application.cacheRoot, "e2e/preview.log"), "utf8")), { mode: 0o600 });
      bootstrap = JSON.parse(await readFile(bootstrapPath, "utf8"));
      check(bootstrap.runId === runId && bootstrap.baseUrl === base.origin, "bootstrap_scope");
      return bootstrap;
    },
    async bind(receipt) {
      check(!await checkoutPreviewListening({ url: base }), "bootstrap_still_running");
      const input = JSON.parse(await readFile(inputPath, "utf8"));
      check(input.accountId === accountId && input.product.priceId === priceId && input.product.kind === "one_time"
        && input.product.amountMinor === 500 && input.product.currency === "usd", "catalog_scope");
      fixture = await installCheckoutExecutionFixture({ projectRoot: application.hostRoot, sourceRoot, authorityPath, receipt, productRef: { id: input.product.id, revision: input.product.revision } });
      secrets.push(fixture.authority.capability);
    },
    async start() {
      const current = requireFixture(fixture);
      await command({ executable: process.execPath, phase: "wrapper-build", args: ["packages/tooling/src/application/command.mjs", "--app", application.id, "build"], extra: {
        PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1", PROMOTION_CHECKOUT_AUTHORITY_FILE: authorityPath,
      } });
      const owned = child({ phase: "wrapper-preview", args: ["wrangler", "dev", "--local", `--config=${join(application.hostOutputRoot, "server/wrangler.json")}`,
        `--env-file=${runtimePath}`, `--port=${base.port}`, `--persist-to=${join(application.cacheRoot, "e2e/wrangler-state")}`],
        extra: { X_LOCAL_EXPLORER: "true", PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1" } });
      const preview = owned.processChild;
      const deadline = Date.now() + readinessMs;
      while (Date.now() < deadline) {
        check(preview.exitCode === null && preview.signalCode === null, "preview_exited");
        try {
          const response = await fetch(base, { redirect: "manual", signal: AbortSignal.timeout(1000) });
          if (response.status < 500) {
            await appendFile(join(application.cacheRoot, "e2e/preview.log"), scrub(owned.output()));
            check(current.authority.checkout.actorId === bootstrap.buyer.userId, "bound_buyer_changed");
            return;
          }
        } catch { /* Finite readiness observation never dispatches a Checkout command. */ }
        await delay(100);
      }
      throw new Error("checkout_execution:preview_not_ready");
    },
    async setup(kind) {
      const current = requireFixture(fixture);
      const response = await fetch(new URL(CHECKOUT_RECOVERY_SETUP_PATH, base), { method: "POST", signal: AbortSignal.timeout(setupMs),
        headers: { "content-type": "application/json", [CHECKOUT_RECOVERY_CAPABILITY_HEADER]: current.authority.capability },
        body: JSON.stringify({ kind, runId }) });
      const result: SandboxCheckoutSetupResult = await response.json();
      check(["ready", "linked", "unknown", "refused"].includes(result.status), "invalid_setup_response");
      return result;
    },
    async journey() {
      await command({ executable: inputs.journey.command, phase: "staff-browser", args: inputs.journey.args,
        extra: { PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1", PROMOTION_CHECKOUT_AUTHORITY_FILE: authorityPath } });
      return JSON.parse(await readFile(journeyPath, "utf8"));
    },
    async cleanup(original) {
      const authority = requireFixture(fixture).authority;
      try {
        const response = await fetch(new URL(CHECKOUT_RECOVERY_SETUP_PATH, base), { method: "POST", signal: AbortSignal.timeout(setupMs),
          headers: { "content-type": "application/json", [CHECKOUT_RECOVERY_CAPABILITY_HEADER]: authority.capability },
          body: JSON.stringify({ kind: "cleanup", runId }) });
        const observed = await response.json();
        await retain({ name: "native-cleanup-envelope", value: observed });
        if (response.ok && typeof observed === "object" && observed !== null && "status" in observed
          && typeof observed.status === "string" && ["expired", "already_expired", "retained"].includes(observed.status)) {
          return observed;
        }
      } catch {
        await retain({ name: "native-cleanup-envelope-unknown", value: { status: "unknown", absenceProved: false } });
      }
      // Captured descriptor survives a failed local receipt; native helper independently verifies exact ownership.
      await command({ executable: inputs.journey.command, phase: "standalone-cleanup", args: inputs.journey.args,
        extra: { PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1", PROMOTION_CHECKOUT_PHASE: "cleanup",
          PROMOTION_CHECKOUT_AUTHORITY_FILE: authorityPath, PROMOTION_CHECKOUT_ORIGINAL: JSON.stringify(original),
          PROMOTION_CHECKOUT_NATIVE_RESULT: join(artifacts, "standalone-cleanup-result.json") } });
      return JSON.parse(await readFile(join(artifacts, "standalone-cleanup-result.json"), "utf8"));
    },
    async reread(original) {
      if (!original) {
        return { status: "unknown", reason: "no_observed_session", absenceProved: false };
      }
      await command({ executable: inputs.journey.command, phase: "original-provider-get", args: inputs.journey.args,
        extra: { PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1", PROMOTION_CHECKOUT_PHASE: "reread",
          PROMOTION_CHECKOUT_AUTHORITY_FILE: authorityPath, PROMOTION_CHECKOUT_ORIGINAL: JSON.stringify(original),
          PROMOTION_CHECKOUT_NATIVE_RESULT: join(artifacts, "original-provider-get-result.json") } });
      return JSON.parse(await readFile(join(artifacts, "original-provider-get-result.json"), "utf8"));
    },
    stop: stopOwned,
    async dispose() {
      const failures: unknown[] = [];
      if (fixture) {
        await removeCheckoutExecutionFixture(fixture).catch((error: unknown) => failures.push(error));
      }
      await rm(runtimePath, { force: true }).catch((error: unknown) => failures.push(error));
      if (catalogPrepared) {
        await command({ executable: inputs.catalog.command, phase: "catalog-cleanup", args: [...inputs.catalog.args,
          "--mode", "cleanup", "--kind", "one_time", "--isolation-dir", projectRoot, "--run-id", runId] })
          .catch((error: unknown) => failures.push(error));
      }
      if (failures.length > 0) {
        throw new Error("checkout_execution:output_cleanup_failed");
      }
    },
    retain,
  });
  process.off("SIGINT", interrupted);
  process.off("SIGTERM", interrupted);
  process.stdout.write(JSON.stringify({ status: result.status, artifacts, primary: result.primary, cleanupFailures: result.cleanupFailures }) + "\n");
  process.exitCode = result.status === "passed" ? 0 : 1;
}

function requireFixture(fixture: CheckoutExecutionFixture | undefined): CheckoutExecutionFixture {
  check(fixture, "authority_not_bound");
  return fixture;
}
function signal(child: ChildProcess, value: NodeJS.Signals) {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) {
    return;
  }
  try {
    process.kill(-child.pid, value);
  } catch {
    child.kill(value);
  }
}
async function waitIdle(url: URL) {
  const deadline = Date.now() + 10_000;
  while (await checkoutPreviewListening({ url })) {
    check(Date.now() < deadline, "owned_preview_still_listening");
    await delay(50);
  }
}
function check(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("checkout_execution:" + code);
  }
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  void main().catch(() => {
    process.stderr.write("checkout_execution:startup_failed; no raw credential or provider error is printed\n");
    process.exitCode = 1;
  });
}
