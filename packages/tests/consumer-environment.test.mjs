import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import test from "node:test";
import { promisify } from "node:util";
import { resolveApplicationContext } from "../tooling/src/application/context.mjs";
import { applicationEnvironment } from "../tooling/src/application/launcher.mjs";
import { detachedEnvironment } from "./consumer-environment.mjs";

const application = resolveApplicationContext();
const execute = promisify(execFile);
const unrelatedOptions = '--enable-source-maps --conditions="consumer fixture" --import=data:text/javascript,globalThis.__consumerPreload=true';
const inherited = applicationEnvironment({ context: application, env: {
  ...process.env, NODE_OPTIONS: unrelatedOptions, CONSUMER_FIXTURE_TOKEN: "fixture-secret", CONSUMER_UNRELATED: "retained",
} });

void test("detaching removes only launcher authority and requested credentials while retaining unrelated Node options", () => {
  const detached = detachedEnvironment({ context: application, env: inherited, credentialPrefixes: ["CONSUMER_FIXTURE"] });
  assert.equal(detached.NODE_OPTIONS, unrelatedOptions);
  assert.equal(detached.CONSUMER_UNRELATED, "retained");
  assert.equal(detached.CONSUMER_FIXTURE_TOKEN, undefined);
  for (const key of ["XSAAS_APP", "XSAAS_APP_ROOT", "XSAAS_WORKSPACE_ROOT"]) {
    assert.equal(detached[key], undefined, key);
    assert.ok(inherited[key], key);
  }
  const onlyResolver = applicationEnvironment({ context: application, env: {} });
  assert.equal(detachedEnvironment({ context: application, env: onlyResolver }).NODE_OPTIONS, undefined);
  assert.equal(detachedEnvironment({ context: application, env: { NODE_OPTIONS: `"${onlyResolver.NODE_OPTIONS}"` } }).NODE_OPTIONS, undefined);
});

void test("detached native consumers refuse repository projections while explicit workspace children retain selection", async (t) => {
  const directory = await mkdtemp(path.join(tmpdir(), "consumer-environment-"));
  t.after(async () => {
    await rm(directory, { recursive: true, force: true });
  });
  const detached = detachedEnvironment({ context: application, env: inherited, credentialPrefixes: ["CONSUMER_FIXTURE"] });
  const detachedSource = `
const selection = await import('@xsaas/app/config/i18n/config.ts').then(() => 'leaked', error => error.code);
console.log(JSON.stringify({selection,preloaded:globalThis.__consumerPreload,sourceMaps:process.sourceMapsEnabled,unrelated:process.env.CONSUMER_UNRELATED}));`;
  const workspaceSource = `
import { resolveApplicationContext } from '@xsaas/tooling/application/context.mjs';
console.log(JSON.stringify({selection:resolveApplicationContext().id,preloaded:globalThis.__consumerPreload,sourceMaps:process.sourceMapsEnabled}));`;
  const [consumer, workspace] = await Promise.all([
    execute(process.execPath, ["--input-type=module", "--eval", detachedSource], { cwd: directory, env: detached, timeout: 10_000 }),
    execute(process.execPath, ["--input-type=module", "--eval", workspaceSource], { cwd: directory, env: applicationEnvironment({ context: application, env: detached }), timeout: 10_000 }),
  ]);
  assert.deepEqual(JSON.parse(consumer.stdout), { selection: "ERR_MODULE_NOT_FOUND", preloaded: true, sourceMaps: true, unrelated: "retained" });
  assert.deepEqual(JSON.parse(workspace.stdout), { selection: application.id, preloaded: true, sourceMaps: true });
});
