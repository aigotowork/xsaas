import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test, vi } from "vitest";
import { appAliases, discoverApplications, resolveApplicationContext, resolveSourceSpecifier } from "../../packages/tooling/src/application/context.mjs";
import { launcher } from "../../packages/tooling/src/application/launcher.mjs";
import { applicationTestPaths } from "../../scripts/checks/application.mjs";

const roots = [];
afterEach(() => {
  vi.unstubAllEnvs();
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("application selection rejects absent, unknown, escaping and symlinked product roots", () => {
  const root = fixture();
  vi.stubEnv("XSAAS_APP", "");
  for (const app of [undefined, "", "../alpha", "alpha/../beta", "Alpha", "alpha--beta", "unknown"]) {
    expect(() => resolveApplicationContext({ root, app })).toThrow();
  }
  symlinkSync(join(root, "apps/alpha"), join(root, "apps/linked"), "dir");
  expect(() => resolveApplicationContext({ root, app: "linked" })).toThrow();
  writeFileSync(join(root, "apps/alpha/package.json"), JSON.stringify({ xsaas: { id: "beta" } }));
  expect(() => resolveApplicationContext({ root, app: "alpha" })).toThrow(/identity/);
});

test("selected source projection, writes, caches and native child context stay isolated", async () => {
  const root = fixture();
  const contexts = discoverApplications({ root });
  expect(contexts.map((context) => context.id)).toEqual(["alpha", "beta"]);
  for (const context of contexts) {
    const sibling = contexts.find((candidate) => candidate !== context);
    for (const field of ["generatedRoot", "outputRoot", "hostOutputRoot", "clientOutputRoot", "adminOutputRoot", "cacheRoot", "wranglerConfigPath"]) {
      expect(context[field]).not.toBe(sibling[field]);
    }
    const selected = resolveSourceSpecifier({ context, specifier: "@xsaas/app/generated/identity.mjs" });
    expect(selected).toBe(join(context.generatedRoot, "identity.mjs"));
    expect(() => resolveSourceSpecifier({ context, specifier: "@xsaas/app/../../outside.mjs" })).toThrow(/escapes/);
    expect(appAliases(context).node.appRoot).toBe(context.appRoot);
    mkdirSync(context.outputRoot, { recursive: true });
    const receipt = join(context.outputRoot, "receipt.json");
    const code = "import {writeFileSync} from 'node:fs'; import {identity} from '@xsaas/app/generated/identity.mjs'; writeFileSync(process.env.RECEIPT,JSON.stringify({identity,selected:process.env.XSAAS_APP}));";
    expect(await launcher({ app: context.id, root, command: process.execPath, args: ["--input-type=module", "-e", code], env: { ...process.env, RECEIPT: receipt } })).toBe(0);
    expect(JSON.parse(readFileSync(receipt, "utf8"))).toEqual({ identity: context.id, selected: context.id });
  }
});

test("discovery retains shared suites and selects product scenarios without generated/build inputs", () => {
  const root = fixture();
  const alpha = applicationTestPaths({ application: resolveApplicationContext({ root, app: "alpha" }) });
  const beta = applicationTestPaths({ application: resolveApplicationContext({ root, app: "beta" }) });
  expect(alpha.unit).toContain("packages/*/src/**/*.test.{ts,tsx,mjs,mts}");
  expect(alpha.integration).toContain("tests/integration/**/*.test.ts");
  expect(alpha.integration).toContain("apps/alpha/tests/integration/**/*.test.ts");
  expect(beta.integration).toContain("apps/beta/tests/integration/**/*.test.ts");
  expect(alpha.e2e).toEqual(["apps/alpha/tests/e2e/**/*.test.ts"]);
  expect(alpha.unitExclude).toEqual(expect.arrayContaining(["**/tests/e2e/**", "**/tests/integration/**", "**/*.browser.test.*"]));
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "xsaas-application-context-"));
  roots.push(root);
  mkdirSync(join(root, "packages"));
  for (const id of ["alpha", "beta"]) {
    const appRoot = join(root, "apps", id);
    mkdirSync(join(appRoot, "generated"), { recursive: true });
    writeFileSync(join(appRoot, "package.json"), JSON.stringify({ private: true, type: "module", xsaas: { id } }));
    writeFileSync(join(appRoot, "generated/identity.mjs"), `export const identity = ${JSON.stringify(id)};\n`);
  }
  return root;
}
