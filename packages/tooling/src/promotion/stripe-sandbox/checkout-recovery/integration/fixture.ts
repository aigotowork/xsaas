/** @aiPurpose Own only generated Checkout wrapper/config/private authority and build outputs, preserving bootstrap D1. */
import { randomBytes } from "node:crypto";
import { lstat, readFile, realpath, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { parse, type ParseError } from "jsonc-parser";
import { resolveSandboxApplication, sandboxBuildOutputs } from "../../isolation/application.mjs";
import { isIsolatedSandboxProjectRoot, isSandboxPathInside } from "../../isolation/paths.mjs";
import { CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID, sandboxCheckoutRecoveryOverlaySource, validateCheckoutRecoveryAuthority } from "../authority.ts";
import type { SandboxCheckoutRecoveryAuthority } from "../contracts";
import type { CheckoutBootstrapReceipt } from "./lifecycle";

export interface CheckoutExecutionFixture {
  projectRoot: string; sourceRoot: string; authority: SandboxCheckoutRecoveryAuthority;
  authorityPath: string; wrapperPath: string; configPath: string; cacheDir: string;
}

/** @aiPurpose Bind actual bootstrap identities after normal setup has stopped. @aiUsage Requires clean owned outputs; never resets or edits local D1. */
export async function installCheckoutExecutionFixture({ projectRoot, sourceRoot, authorityPath, receipt, productRef }: {
  projectRoot: string; sourceRoot: string; authorityPath: string; receipt: CheckoutBootstrapReceipt;
  productRef: { id: string; revision: number };
}): Promise<CheckoutExecutionFixture> {
  const root = await realpath(projectRoot);
  requireFixture(await isIsolatedSandboxProjectRoot({ projectRoot: root, sourceRoot }), "isolated_project");
  requireFixture(receipt.schemaVersion === 1 && receipt.emptyWorkspace && /^[a-z0-9][a-z0-9-]{0,40}$/.test(receipt.runId)
    && receipt.staff.userId !== receipt.buyer.userId && receipt.staff.workspaceId !== receipt.buyer.workspaceId, "bootstrap_identity");
  const authority: SandboxCheckoutRecoveryAuthority = {
    runId: receipt.runId, accountId: CHECKOUT_RECOVERY_SANDBOX_ACCOUNT_ID, mode: "test", apiVersion: "2026-08-26.dahlia",
    capability: randomBytes(32).toString("hex"), staffUserId: receipt.staff.userId,
    checkout: { target: { workspaceId: receipt.buyer.workspaceId }, productRef, quantity: 1,
      actorId: receipt.buyer.userId, requestKey: "checkout-recovery-" + receipt.runId, returnUrl: receipt.baseUrl + "/dashboard/billing/history" },
  };
  validateCheckoutRecoveryAuthority(authority);
  const fixture = { projectRoot: root, sourceRoot: await realpath(sourceRoot), authority, authorityPath: resolve(authorityPath),
    wrapperPath: join(root, `.promotion-checkout-${receipt.runId}.ts`),
    configPath: join(root, `.promotion-checkout-${receipt.runId}.wrangler.json`),
    cacheDir: join(root, `.promotion-checkout-${receipt.runId}.cache`) };
  const errors: ParseError[] = [];
  const config = parse(await readFile(join(root, "wrangler.jsonc"), "utf8"), errors, { allowTrailingComma: true });
  requireFixture(errors.length === 0 && config.main === "./worker-entrypoint.ts", "original_entry_required");
  requireFixture(await realpath(dirname(fixture.authorityPath)) !== root
    && !isSandboxPathInside({ parent: root, child: fixture.authorityPath }), "private_authority_location");
  for (const path of [fixture.authorityPath, fixture.wrapperPath, fixture.configPath, fixture.cacheDir]) {
    requireFixture(!await exists(path), "output_already_exists");
  }
  const application = resolveSandboxApplication({ projectRoot: root });
  for (const path of sandboxBuildOutputs(application)) {
    await assertOwnedPath({ root: application.appRoot, path });
  }
  const generated = { ...config, main: fixture.wrapperPath, routes: [], workers_dev: false };
  const created: string[] = [];
  try {
    for (const [path, content] of [[fixture.authorityPath, JSON.stringify(fixture) + "\n"],
      [fixture.wrapperPath, sandboxCheckoutRecoveryOverlaySource(authority)], [fixture.configPath, JSON.stringify(generated) + "\n"]]) {
      await writeFile(path, content, { mode: 0o600, flag: "wx" });
      created.push(path);
    }
    for (const path of sandboxBuildOutputs(application)) {
      await rm(path, { recursive: true, force: true });
    }
  } catch (error) {
    for (const path of created.reverse()) {
      await rm(path, { force: true });
    }
    throw error;
  }
  return fixture;
}

/** @aiPurpose Validate generated build input without accepting arbitrary config paths. @aiUsage Vite uses this only under explicit isolated Checkout opt-in. */
export async function loadCheckoutExecutionFixture({ authorityPath, projectRoot, runId }: {
  authorityPath: string; projectRoot: string; runId: string;
}): Promise<CheckoutExecutionFixture> {
  const root = await realpath(projectRoot);
  const fixture: CheckoutExecutionFixture = JSON.parse(await readFile(authorityPath, "utf8"));
  requireFixture(fixture.projectRoot === root && fixture.authorityPath === resolve(authorityPath) && fixture.authority.runId === runId
    && fixture.wrapperPath === join(root, `.promotion-checkout-${runId}.ts`)
    && fixture.configPath === join(root, `.promotion-checkout-${runId}.wrangler.json`)
    && fixture.cacheDir === join(root, `.promotion-checkout-${runId}.cache`), "fixture_identity");
  requireFixture(await isIsolatedSandboxProjectRoot({ projectRoot: root, sourceRoot: fixture.sourceRoot }), "isolated_project");
  validateCheckoutRecoveryAuthority(fixture.authority);
  await assertOwnedPath({ root, path: fixture.wrapperPath });
  await assertOwnedPath({ root, path: fixture.configPath });
  await assertOwnedPath({ root, path: fixture.cacheDir });
  requireFixture(await readFile(fixture.wrapperPath, "utf8") === sandboxCheckoutRecoveryOverlaySource(fixture.authority), "wrapper_drift");
  const config = JSON.parse(await readFile(fixture.configPath, "utf8"));
  const errors: ParseError[] = [];
  const original = parse(await readFile(join(root, "wrangler.jsonc"), "utf8"), errors, { allowTrailingComma: true });
  requireFixture(errors.length === 0 && original.main === "./worker-entrypoint.ts"
    && JSON.stringify(config) === JSON.stringify({ ...original, main: fixture.wrapperPath, routes: [], workers_dev: false }), "config_drift");
  return fixture;
}

/** @aiPurpose Remove exact generated/private outputs after process shutdown; keep bootstrap identities and D1 evidence. @aiUsage The caller retains the fixture from installation and never supplies unrelated outputs. */
export async function removeCheckoutExecutionFixture(fixture: CheckoutExecutionFixture): Promise<void> {
  const loaded = await loadCheckoutExecutionFixture({ ...fixture, runId: fixture.authority.runId });
  const application = resolveSandboxApplication(loaded);
  for (const path of sandboxBuildOutputs(application)) {
    await assertOwnedPath({ root: application.appRoot, path });
  }
  for (const path of [loaded.wrapperPath, loaded.configPath, loaded.cacheDir,
    ...sandboxBuildOutputs(application)]) {
    await rm(path, { force: true, recursive: true });
  }
  await rm(loaded.authorityPath);
}

async function assertOwnedPath({ root, path }: { root: string; path: string }) {
  requireFixture(isSandboxPathInside({ parent: root, child: path }) && path !== root, "output_ownership");
  let current = path;
  while (current !== root) {
    const stat = await lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") {
        return null;
      }
      throw error;
    });
    requireFixture(!stat?.isSymbolicLink(), "symlink_output");
    current = dirname(current);
  }
}
async function exists(path: string) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") {
      return false;
    }
    throw error;
  }
}
function requireFixture(condition: unknown, code: string): asserts condition {
  if (!condition) {
    throw new Error("checkout_execution:" + code);
  }
}
