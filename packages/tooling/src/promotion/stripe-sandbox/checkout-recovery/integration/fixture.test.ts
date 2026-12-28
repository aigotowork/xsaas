/** @aiPurpose Check generated fixture ownership and same-state preservation using private temporary files only. */
import { mkdtemp, mkdir, readFile, rm, stat, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { installCheckoutExecutionFixture, loadCheckoutExecutionFixture, removeCheckoutExecutionFixture } from "./fixture";
import type { CheckoutBootstrapReceipt } from "./lifecycle";

const owned: string[] = [];
afterEach(async () => {
  for (const path of owned.splice(0)) {
    await rm(path, { recursive: true, force: true });
  }
});
async function input() {
  const root = await mkdtemp(join(tmpdir(), "checkout-execution-files-"));
  owned.push(root);
  const projectRoot = join(root, "project/apps/fixture/host");
  const sourceRoot = join(root, "source");
  await Promise.all([mkdir(projectRoot, { recursive: true }), mkdir(sourceRoot), mkdir(join(root, "evidence"))]);
  await writeFile(join(projectRoot, "../package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
  await mkdir(join(projectRoot, "../.cache/e2e/wrangler-state"), { recursive: true });
  await writeFile(join(projectRoot, "../.cache/e2e/wrangler-state/owned-test-sentinel"), "same controlled state");
  await writeFile(join(projectRoot, "wrangler.jsonc"), '{\n// Native Wrangler JSONC accepts trailing commas.\n"main":"./worker-entrypoint.ts","vars":{"ORIGINAL":"kept",},\n}');
  const receipt: CheckoutBootstrapReceipt = { schemaVersion: 1, runId: "finite", baseUrl: "http://127.0.0.1:12345", emptyWorkspace: true,
    staff: { userId: "staff", workspaceId: "staff-workspace", email: "staff@example.invalid" },
    buyer: { userId: "buyer", workspaceId: "buyer-workspace", email: "buyer@example.invalid" } };
  return { projectRoot, sourceRoot, authorityPath: join(root, "evidence/private.json"), receipt, productRef: { id: "actual-product", revision: 1 } };
}

test("authority uses actual bootstrap IDs; wrapper transition and removal preserve the same state", async () => {
  const args = await input();
  await mkdir(join(args.projectRoot, "../.build/host"), { recursive: true });
  await writeFile(join(args.projectRoot, "../.build/host/bootstrap-output"), "owned first build");
  const fixture = await installCheckoutExecutionFixture(args);
  expect(fixture.authority.checkout.actorId).toBe(args.receipt.buyer.userId);
  expect(fixture.authority.staffUserId).toBe(args.receipt.staff.userId);
  expect(fixture.authority.checkout.target).toEqual({ workspaceId: args.receipt.buyer.workspaceId });
  expect((await stat(fixture.authorityPath)).mode & 0o777).toBe(0o600);
  expect(await readFile(join(args.projectRoot, "../.cache/e2e/wrangler-state/owned-test-sentinel"), "utf8")).toBe("same controlled state");
  expect(await stat(join(args.projectRoot, "../.build/host")).catch(() => null)).toBeNull();
  expect(await loadCheckoutExecutionFixture({ ...args, runId: "finite" })).toEqual(fixture);
  await expect(loadCheckoutExecutionFixture({ ...args, projectRoot: join(args.projectRoot, "../../.."), runId: "finite" })).rejects.toThrow("fixture_identity");
  await removeCheckoutExecutionFixture(fixture);
  expect(await stat(fixture.wrapperPath).catch(() => null)).toBeNull();
  expect(await stat(fixture.authorityPath).catch(() => null)).toBeNull();
  expect(await readFile(join(args.projectRoot, "../.cache/e2e/wrangler-state/owned-test-sentinel"), "utf8")).toBe("same controlled state");
});

test("preexisting generated output is refused without touching bootstrap outputs/state", async () => {
  const args = await input();
  await writeFile(join(args.projectRoot, ".promotion-checkout-finite.ts"), "borrowed");
  await expect(installCheckoutExecutionFixture(args)).rejects.toThrow("output_already_exists");
  expect(await readFile(join(args.projectRoot, ".promotion-checkout-finite.ts"), "utf8")).toBe("borrowed");
  expect(await stat(args.authorityPath).catch(() => null)).toBeNull();
});

test("symlink build output cannot authorize deletion outside the owned project", async () => {
  const args = await input();
  await writeFile(join(args.sourceRoot, "must-remain"), "borrowed");
  await mkdir(join(args.projectRoot, "../.build"), { recursive: true });
  await symlink(args.sourceRoot, join(args.projectRoot, "../.build/host"));
  await expect(installCheckoutExecutionFixture(args)).rejects.toThrow("symlink_output");
  expect(await readFile(join(args.sourceRoot, "must-remain"), "utf8")).toBe("borrowed");
  expect(await stat(args.authorityPath).catch(() => null)).toBeNull();
});

test("drifted wrapper refuses cleanup instead of deleting unowned outputs", async () => {
  const args = await input();
  const fixture = await installCheckoutExecutionFixture(args);
  await writeFile(fixture.wrapperPath, "replacement");
  await expect(removeCheckoutExecutionFixture(fixture)).rejects.toThrow("wrapper_drift");
  expect(await readFile(fixture.wrapperPath, "utf8")).toBe("replacement");
  expect(await stat(fixture.authorityPath)).toBeDefined();
});

test("actual staff and buyer must differ before binding authority", async () => {
  const args = await input();
  args.receipt.staff.userId = args.receipt.buyer.userId;
  await expect(installCheckoutExecutionFixture(args)).rejects.toThrow("bootstrap_identity");
  expect(await stat(args.authorityPath).catch(() => null)).toBeNull();
});

test.each(['{"main":"./worker-entrypoint.ts",,}', '{"main":"./foreign-entry.ts",}'])("invalid or foreign native configuration refuses binding: %s", async (source) => {
  const args = await input();
  await writeFile(join(args.projectRoot, "wrangler.jsonc"), source);
  await expect(installCheckoutExecutionFixture(args)).rejects.toThrow("original_entry_required");
  expect(await stat(args.authorityPath).catch(() => null)).toBeNull();
  expect(await readFile(join(args.projectRoot, "../.cache/e2e/wrangler-state/owned-test-sentinel"), "utf8")).toBe("same controlled state");
});
