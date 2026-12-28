/** @aiPurpose Admit one isolated target phase before loading its native Vitest config. */
import { lstat, readFile, realpath } from "node:fs/promises";
import { dirname, isAbsolute, join, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { parseArgs, parseEnv } from "node:util";
import { createConnection } from "node:net";
import { resolveApplicationContext } from "../../../../application/context.mjs";
import { launcher } from "../../../../application/launcher.mjs";
import { isIsolatedSandboxProjectRoot, isSandboxPathInside } from "../../isolation/paths.mjs";
import { loadCheckoutExecutionFixture } from "./fixture.ts";
import { selectCheckoutProviderEnvironment } from "./lifecycle.ts";
import { checkoutRecoveryPhasePlan } from "./phase-plan.mjs";

interface PhaseInput {
  application: ReturnType<typeof resolveApplicationContext>;
  phase: string;
  sourceRoot: string;
  env?: NonNullable<Parameters<typeof launcher>[0]["env"]>;
  run?: typeof launcher;
}

/** Import the target's own launcher; a source-side loader cannot stand in for it. */
export async function loadCheckoutTargetEnvironment({ application }: { application: PhaseInput["application"] }) {
  const file = join(application.repoRoot, "packages/tooling/src/application/launcher.mjs");
  if (await realpath(file) !== file) {
    throw phaseFailure("target_loader_identity");
  }
  const { applicationEnvironment } = await import(pathToFileURL(file).href);
  if (typeof applicationEnvironment !== "function") {
    throw phaseFailure("target_loader_unavailable");
  }
  return applicationEnvironment;
}

/** Conservatively refuse an occupied or unobservable loopback port before bootstrap. */
export async function checkoutPreviewListening({ url }: { url: URL }): Promise<boolean> {
  return new Promise((resolveListening) => {
    const socket = createConnection({ host: url.hostname.replace(/^\[|\]$/g, ""), port: Number(url.port) });
    socket.once("connect", () => {
      socket.destroy();
      resolveListening(true);
    });
    socket.once("error", () => {
      socket.destroy();
      resolveListening(false);
    });
    socket.setTimeout(1000, () => {
      socket.destroy();
      resolveListening(true);
    });
  });
}

/** The original runner supplies a private runtime receipt before any target reset/build. */
export async function runCheckoutRecoveryPhase({ application, phase, sourceRoot, env = process.env, run = launcher }: PhaseInput) {
  const plan = checkoutRecoveryPhasePlan({ application, phase });
  if (env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1") {
    throw phaseFailure("explicit_opt_in_required");
  }
  if (!isAbsolute(sourceRoot) || await realpath(sourceRoot) !== sourceRoot
    || await realpath(application.repoRoot) !== application.repoRoot) {
    throw phaseFailure("canonical_roots_required");
  }
  if (!await isIsolatedSandboxProjectRoot({ projectRoot: application.repoRoot, sourceRoot })) {
    throw phaseFailure("isolated_project");
  }
  const source = resolveApplicationContext({ app: application.id, root: sourceRoot });
  if (source.id !== application.id) {
    throw phaseFailure("source_target_identity");
  }
  const target = resolveApplicationContext({ app: application.id, root: application.repoRoot });
  if (application.appRoot !== target.appRoot || application.hostRoot !== target.hostRoot) {
    throw phaseFailure("source_target_identity");
  }
  const runtime = await readPhaseRuntime({ env });
  if (isSandboxPathInside({ parent: sourceRoot, child: runtime.artifacts })
    || isSandboxPathInside({ parent: application.repoRoot, child: runtime.artifacts })) {
    throw phaseFailure("private_runtime_location");
  }
  if (phase === "bootstrap") {
    await admitBootstrap({ application, env, runtime });
  } else {
    await admitJourney({ application, sourceRoot, env, runtime });
  }
  const code = await run({ app: application.id, root: application.repoRoot, command: plan.command, args: plan.args, cwd: plan.cwd, env });
  if (typeof code !== "number" || !Number.isInteger(code)) {
    throw phaseFailure("invalid_child_exit");
  }
  return code;
}

async function readPhaseRuntime({ env }: { env: NonNullable<PhaseInput["env"]> }) {
  const runtimePath = env.PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE;
  if (!runtimePath || !isAbsolute(runtimePath) || await realpath(runtimePath) !== runtimePath) {
    throw phaseFailure("runtime_receipt_required");
  }
  const runtime = parseEnv(await readFile(runtimePath, "utf8"));
  for (const [key, value] of Object.entries(runtime)) {
    if (env[key] !== value) {
      throw phaseFailure("runtime_receipt_mismatch");
    }
  }
  selectCheckoutProviderEnvironment({ credentials: runtime });
  const runId = runtime.PROMOTION_STRIPE_SANDBOX_RUN_ID;
  if (!runId || !/^[a-z0-9][a-z0-9-]{0,40}$/.test(runId)) {
    throw phaseFailure("invalid_run_id");
  }
  const artifacts = dirname(runtimePath);
  function receiptPath({ key, name }: { key: string; name: string }): string {
    const file = runtime[key];
    if (file !== join(artifacts, name)) {
      throw phaseFailure("receipt_scope");
    }
    return file;
  }
  const receipts = {
    bootstrap: receiptPath({ key: "PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT", name: "bootstrap.json" }),
    bootstrapProcess: receiptPath({ key: "PROMOTION_CHECKOUT_BOOTSTRAP_PROCESS_FILE", name: "bootstrap-process.json" }),
    setup: receiptPath({ key: "PROMOTION_CHECKOUT_SETUP_RECEIPT", name: "setup.json" }),
    journey: receiptPath({ key: "PROMOTION_CHECKOUT_JOURNEY_RECEIPT", name: "journey.private-result.json" }),
  };
  if (runtime.PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE !== runtimePath) {
    throw phaseFailure("receipt_scope");
  }
  const base = new URL(runtime.E2E_BASE_URL ?? "");
  if (base.protocol !== "http:" || !["localhost", "127.0.0.1", "[::1]"].includes(base.hostname)
    || !base.port || base.pathname !== "/" || base.search || base.hash || base.username || base.password) {
    throw phaseFailure("loopback_origin_required");
  }
  return { receipts, artifacts, runId, base };
}

async function admitBootstrap({ application, env, runtime }: {
  application: PhaseInput["application"]; env: NonNullable<PhaseInput["env"]>; runtime: Awaited<ReturnType<typeof readPhaseRuntime>>;
}) {
  if (env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY !== "bootstrap" || env.PROMOTION_CHECKOUT_PHASE
    || env.PROMOTION_CHECKOUT_AUTHORITY_FILE) {
    throw phaseFailure("bootstrap_mode_required");
  }
  for (const file of [join(application.cacheRoot, "e2e/wrangler-state"), runtime.receipts.bootstrap, runtime.receipts.bootstrapProcess]) {
    if (await pathExists(file)) {
      throw phaseFailure("fresh_bootstrap_state_required");
    }
  }
  if (await checkoutPreviewListening({ url: runtime.base })) {
    throw phaseFailure("port_already_owned");
  }
}

async function admitJourney({ application, sourceRoot, env, runtime }: {
  application: PhaseInput["application"]; sourceRoot: string; env: NonNullable<PhaseInput["env"]>; runtime: Awaited<ReturnType<typeof readPhaseRuntime>>;
}) {
  if (env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY !== "1"
    || ![undefined, "cleanup", "reread"].includes(env.PROMOTION_CHECKOUT_PHASE)) {
    throw phaseFailure("journey_mode_required");
  }
  if (env.PROMOTION_CHECKOUT_AUTHORITY_FILE !== join(runtime.artifacts, "authority.private.json")) {
    throw phaseFailure("receipt_scope");
  }
  const fixture = await loadCheckoutExecutionFixture({ authorityPath: env.PROMOTION_CHECKOUT_AUTHORITY_FILE,
    projectRoot: application.hostRoot, runId: runtime.runId });
  if (fixture.sourceRoot !== sourceRoot) {
    throw phaseFailure("source_target_identity");
  }
  const bootstrap = JSON.parse(await readFile(runtime.receipts.bootstrap, "utf8"));
  if (bootstrap.runId !== runtime.runId || bootstrap.baseUrl !== runtime.base.origin
    || bootstrap.buyer.userId !== fixture.authority.checkout.actorId
    || bootstrap.staff.userId !== fixture.authority.staffUserId) {
    throw phaseFailure("bootstrap_scope");
  }
}

async function pathExists(file: string) {
  try {
    await lstat(file);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}

function phaseFailure(code: string) {
  return new Error("checkout_execution:" + code);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const { values } = parseArgs({ options: { phase: { type: "string" }, "source-root": { type: "string" } }, strict: true });
  void runCheckoutRecoveryPhase({ application: resolveApplicationContext(), phase: values.phase ?? "", sourceRoot: values["source-root"] ?? "" })
    .then((code) => { process.exitCode = code; })
    .catch(() => {
      process.stderr.write("checkout_execution:target_phase_refused; no raw credential or provider error is printed\n");
      process.exitCode = 1;
    });
}
