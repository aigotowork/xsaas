import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createConnection, Socket } from "node:net";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { resolveApplicationContext } from "../../../../application/context.mjs";
import { installCheckoutExecutionFixture } from "./fixture.ts";
import { checkoutRecoveryPhasePlan, checkoutRecoveryPlan } from "./phase-plan.mjs";
import { loadCheckoutTargetEnvironment, runCheckoutRecoveryPhase } from "./phase.ts";

vi.mock("node:net", async (original) => ({ ...await original<typeof import("node:net")>(), createConnection: vi.fn() }));
beforeEach(() => {
  vi.mocked(createConnection).mockReset().mockImplementation(() => {
    const socket = new Socket();
    queueMicrotask(() => socket.emit("error", new Error("controlled closed port")));
    return socket;
  });
});

const directories: string[] = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

async function inputs() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "checkout-phase-")));
  directories.push(root);
  const sourceRoot = join(root, "source");
  const targetRoot = join(root, "target");
  for (const snapshot of [sourceRoot, targetRoot]) {
    await mkdir(join(snapshot, "apps/fixture/host"), { recursive: true });
    await writeFile(join(snapshot, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
    await writeFile(join(snapshot, "apps/fixture/host/wrangler.jsonc"), JSON.stringify({ main: "./worker-entrypoint.ts" }));
  }
  const artifacts = join(root, "artifacts");
  await mkdir(artifacts);
  const env: Record<string, string> = {
    PROMOTION_STRIPE_SANDBOX_OPT_IN: "1", PROMOTION_STRIPE_SANDBOX_RUN_ID: "controlled", E2E_BASE_URL: "http://127.0.0.1:18932",
    STRIPE_SECRET_KEY: "sk_test_fixture", NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_fixture", STRIPE_WEBHOOK_SECRET: "whsec_fixture",
    PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE: join(artifacts, "runtime.private.env"),
    PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT: join(artifacts, "bootstrap.json"),
    PROMOTION_CHECKOUT_BOOTSTRAP_PROCESS_FILE: join(artifacts, "bootstrap-process.json"),
    PROMOTION_CHECKOUT_SETUP_RECEIPT: join(artifacts, "setup.json"),
    PROMOTION_CHECKOUT_JOURNEY_RECEIPT: join(artifacts, "journey.private-result.json"),
  };
  await writeFile(env.PROMOTION_STRIPE_SANDBOX_RUNTIME_ENV_FILE, Object.entries(env).map(([key, value]) => `${key}=${JSON.stringify(value)}`).join("\n"), { mode: 0o600 });
  const application = resolveApplicationContext({ app: "fixture", root: targetRoot });
  const sourceApplication = resolveApplicationContext({ app: "fixture", root: sourceRoot });
  return { sourceRoot, application, sourceApplication, artifacts, env, run: vi.fn().mockResolvedValue(17) };
}

test("the real phase port uses target config/cwd/app and returns the native child failure", async () => {
  const input = await inputs();
  const env = { ...input.env, PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "bootstrap" };
  expect(await runCheckoutRecoveryPhase({ ...input, phase: "bootstrap", env })).toBe(17);
  const plan = checkoutRecoveryPhasePlan({ application: input.application, phase: "bootstrap" });
  expect(input.run).toHaveBeenCalledExactlyOnceWith({ app: "fixture", root: input.application.repoRoot,
    command: "vitest", args: ["run", "--config", plan.config], cwd: input.application.repoRoot, env });
  expect(plan.config.startsWith(input.application.repoRoot + "/")).toBe(true);
  expect(plan.config.startsWith(input.sourceRoot + "/")).toBe(false);
});

test("the target interface preserves the source runner's occupied-port refusal before reset", async () => {
  const input = await inputs();
  vi.mocked(createConnection).mockImplementationOnce(() => {
    const socket = new Socket();
    queueMicrotask(() => socket.emit("connect"));
    return socket;
  });
  await expect(runCheckoutRecoveryPhase({ ...input, phase: "bootstrap", env: { ...input.env, PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "bootstrap" } })).rejects.toThrow("port_already_owned");
  expect(input.run).not.toHaveBeenCalled();
});

test("source catalog and target phases keep physical producer and runtime context separate", async () => {
  const { sourceApplication, application: targetApplication } = await inputs();
  const plan = checkoutRecoveryPlan({ sourceApplication, targetApplication });
  expect(plan.catalog).toMatchObject({ producerRoot: sourceApplication.repoRoot, cwd: targetApplication.repoRoot, application: targetApplication });
  expect(plan.catalog.args[0].startsWith(sourceApplication.repoRoot + "/")).toBe(true);
  for (const phase of [plan.bootstrap, plan.journey]) {
    expect(phase).toMatchObject({ producerRoot: targetApplication.repoRoot, cwd: targetApplication.repoRoot, application: targetApplication });
    expect(phase.args[0].startsWith(targetApplication.repoRoot + "/")).toBe(true);
    expect(phase.args.slice(-2)).toEqual(["--source-root", sourceApplication.repoRoot]);
  }
  expect(() => checkoutRecoveryPlan({ sourceApplication, targetApplication: sourceApplication })).toThrow("source_target_identity");
  expect(() => checkoutRecoveryPlan({ sourceApplication, targetApplication: { ...targetApplication, id: "other" } })).toThrow("source_target_identity");
  expect(() => checkoutRecoveryPhasePlan({ application: targetApplication, phase: "unknown" })).toThrow("invalid_phase");
});

test("the real loader boundary imports only target-owned code and refuses source fallback or symlinks", async () => {
  const { application, sourceApplication } = await inputs();
  const relative = "packages/tooling/src/application/launcher.mjs";
  for (const snapshot of [application.repoRoot, sourceApplication.repoRoot]) {
    await mkdir(join(snapshot, "packages/tooling/src/application"), { recursive: true });
  }
  await writeFile(join(sourceApplication.repoRoot, relative), "throw new Error('must not borrow source launcher');");
  await expect(loadCheckoutTargetEnvironment({ application })).rejects.toThrow();
  await writeFile(join(application.repoRoot, relative), "export function applicationEnvironment({context,env}) { return {...env, marker: import.meta.url, app: context.id}; }");
  const environment = await loadCheckoutTargetEnvironment({ application });
  expect(environment({ context: application, env: { retained: "yes" } })).toMatchObject({ app: "fixture", retained: "yes", marker: expect.stringContaining(application.repoRoot) });
  await rm(join(application.repoRoot, relative));
  await symlink(join(sourceApplication.repoRoot, relative), join(application.repoRoot, relative));
  await expect(loadCheckoutTargetEnvironment({ application })).rejects.toThrow("target_loader_identity");
});

test.each([undefined, "cleanup", "reread"])("journey mode %s requires the same target host fixture and bootstrap identities", async (mode) => {
  const input = await inputs();
  const receipt = { schemaVersion: 1 as const, runId: "controlled", baseUrl: input.env.E2E_BASE_URL, emptyWorkspace: true as const,
    staff: { userId: "staff", workspaceId: "staff-space", email: "staff@example.invalid" },
    buyer: { userId: "buyer", workspaceId: "buyer-space", email: "buyer@example.invalid" } };
  const authorityPath = join(input.artifacts, "authority.private.json");
  await installCheckoutExecutionFixture({ projectRoot: input.application.hostRoot, sourceRoot: input.sourceRoot, authorityPath, receipt, productRef: { id: "product", revision: 1 } });
  await writeFile(input.env.PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT, JSON.stringify(receipt));
  const env = { ...input.env, PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "1", PROMOTION_CHECKOUT_AUTHORITY_FILE: authorityPath,
    ...(mode ? { PROMOTION_CHECKOUT_PHASE: mode } : {}) };
  expect(await runCheckoutRecoveryPhase({ ...input, phase: "journey", env })).toBe(17);
  expect(input.run.mock.calls[0][0].args.at(-1)).toBe(checkoutRecoveryPhasePlan({ application: input.application, phase: "journey" }).config);
  input.run.mockClear();
  await writeFile(input.env.PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT, JSON.stringify({ ...receipt, buyer: { ...receipt.buyer, userId: "foreign" } }));
  await expect(runCheckoutRecoveryPhase({ ...input, phase: "journey", env })).rejects.toThrow("bootstrap_scope");
  expect(input.run).not.toHaveBeenCalled();
});

test("target admission rejects missing opt-in, ambient poison, source alias and reused bootstrap state before the port", async () => {
  const input = await inputs();
  const env = { ...input.env, PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY: "bootstrap" };
  const selected = { ...input, phase: "bootstrap", env };
  await expect(runCheckoutRecoveryPhase({ ...selected, env: { ...env, PROMOTION_STRIPE_SANDBOX_OPT_IN: "0" } })).rejects.toThrow("explicit_opt_in");
  await expect(runCheckoutRecoveryPhase({ ...selected, sourceRoot: input.application.repoRoot })).rejects.toThrow("isolated_project");
  await expect(runCheckoutRecoveryPhase({ ...selected, sourceRoot: join(input.sourceRoot, "..") })).rejects.toThrow("isolated_project");
  await expect(runCheckoutRecoveryPhase({ ...selected, application: { ...input.application, hostRoot: input.sourceApplication.hostRoot } })).rejects.toThrow("source_target_identity");
  await expect(runCheckoutRecoveryPhase({ ...selected, sourceRoot: join(input.sourceRoot, "apps") })).rejects.toThrow("Unknown application");
  await expect(runCheckoutRecoveryPhase({ ...selected, env: { ...env, E2E_BASE_URL: "http://foreign.invalid" } })).rejects.toThrow("runtime_receipt_mismatch");
  await symlink(input.sourceRoot, join(input.artifacts, "source-alias"));
  await expect(runCheckoutRecoveryPhase({ ...selected, sourceRoot: join(input.artifacts, "source-alias") })).rejects.toThrow("canonical_roots_required");
  await mkdir(join(input.application.cacheRoot, "e2e/wrangler-state"), { recursive: true });
  await expect(runCheckoutRecoveryPhase(selected)).rejects.toThrow("fresh_bootstrap_state_required");
  expect(input.run).not.toHaveBeenCalled();
});
