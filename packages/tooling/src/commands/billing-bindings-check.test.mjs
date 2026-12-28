import { execFileSync, spawnSync } from "node:child_process";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { afterEach, expect, test } from "vitest";
import bindings from "@xsaas/app/catalog-bindings/stripe.json" with { type: "json" };
import { resolveApplicationContext } from "../application/context.mjs";
import { applicationEnvironment } from "../application/launcher.mjs";

const script = fileURLToPath(new URL("./billing-bindings-check.ts", import.meta.url));
const CLI_TIMEOUT_MS = 15_000;
const APPLICATION = resolveApplicationContext();
const FIXTURE_APP = "billing-fixture";
const DIRECTORIES = [];

afterEach(() => {
  for (const directory of DIRECTORIES.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the build guard validates configured mappings against retained git history", () => {
  const result = execFileSync(process.execPath, [script], { encoding: "utf8", timeout: CLI_TIMEOUT_MS });
  expect(result).toContain(`Validated ${bindings.length} bindings`);
}, CLI_TIMEOUT_MS);

test("the build guard refuses a baseline that could be interpreted as a git option", () => {
  expect(() => execFileSync(process.execPath, [script], { env: { ...process.env, BILLING_CATALOG_BASELINE_REF: "--all" }, stdio: "pipe", timeout: CLI_TIMEOUT_MS })).toThrow();
}, CLI_TIMEOUT_MS);

test("unselected billing performs no catalog, bindings or history I/O and never borrows another app", () => {
  const fixture = isolatedApplication({ billingCatalog: false });
  const otherRoot = join(fixture.context.repoRoot, "apps/other-billing");
  cpSync(fixture.context.appRoot, otherRoot, { recursive: true });
  const otherManifest = readJson(join(otherRoot, "package.json"));
  otherManifest.xsaas.id = "other-billing";
  otherManifest.xsaas.billingCatalog = true;
  writeJson({ path: join(otherRoot, "package.json"), value: otherManifest });
  writeFileSync(join(fixture.context.catalogRoot, "manifest.json"), "poison catalog");
  writeFileSync(fixture.bindingsPath, "poison bindings");
  const probe = prohibitBillingIO({ context: fixture.context, otherRoot });

  const result = runGuard({
    context: fixture.context,
    baselineRef: "nonexistent-billing-fixture-ref",
    preload: probe.preload,
  });
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
  expect(result.stdout).toContain("Application " + fixture.context.id + " has no billing catalog prerequisite.");
  expect(result.stdout).not.toContain("Validated");
  expect(readFileSync(probe.logPath, "utf8")).toBe("armed\n");
}, CLI_TIMEOUT_MS);

test("unselected billing still refuses baseline option syntax", () => {
  const { context } = isolatedApplication({ billingCatalog: false });
  const result = runGuard({ context, baselineRef: "--all" });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("billing_invalid_baseline_ref"),
  });
}, CLI_TIMEOUT_MS);

test("the canonical command refuses an undeclared prerequisite instead of treating it as unselected", () => {
  const { context } = isolatedApplication();
  const manifestPath = join(context.appRoot, "package.json");
  const manifest = readJson(manifestPath);
  delete manifest.xsaas.billingCatalog;
  writeJson({ path: manifestPath, value: manifest });
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("must declare package.json#xsaas.billingCatalog"),
  });
}, CLI_TIMEOUT_MS);

test("the native context refuses a malformed prerequisite before command execution", () => {
  const { context } = isolatedApplication();
  const manifestPath = join(context.appRoot, "package.json");
  const manifest = readJson(manifestPath);
  manifest.xsaas.billingCatalog = "false";
  writeJson({ path: manifestPath, value: manifest });
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("xsaas.billingCatalog must be a boolean"),
  });
}, CLI_TIMEOUT_MS);

test("selected billing validates real catalog prices and retained mappings without credentials or checkout admission", () => {
  const { context } = isolatedApplication();
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({ status: 0, stderr: "" });
  expect(result.stdout).toContain("Validated 1 bindings; retained 1 historical mappings.");
}, CLI_TIMEOUT_MS);

test.each(["catalog/manifest.json", "catalog-bindings/stripe.json"])("selected billing refuses missing %s without falling back to the real app", (missingPath) => {
  const { context } = isolatedApplication();
  rmSync(join(context.appRoot, missingPath));
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("ENOENT"),
  });
  expect(result.stderr).toContain(join(context.appRoot, missingPath));
}, CLI_TIMEOUT_MS);

test("selected billing retains published catalog immutability when checkout is disabled", () => {
  const { context, productPath } = isolatedApplication();
  const product = readJson(productPath);
  product.name += " changed after publication";
  writeJson({ path: productPath, value: product });
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("catalog_published_mutation:"),
  });
}, CLI_TIMEOUT_MS);

test("selected billing refuses deletion of a historical provider mapping", () => {
  const { context, bindingsPath } = isolatedApplication();
  writeJson({ path: bindingsPath, value: [] });
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("historical_binding_changed"),
  });
}, CLI_TIMEOUT_MS);

test("selected billing refuses a new verified price that disagrees with the native product", () => {
  const { context, binding, bindingsPath } = isolatedApplication({ includeBinding: false });
  binding.verifiedPrice.currency = binding.verifiedPrice.currency === "usd" ? "eur" : "usd";
  writeJson({ path: bindingsPath, value: [binding] });
  const result = runGuard({ context });
  expect({ status: result.status, stderr: result.stderr }).toEqual({
    status: 1, stderr: expect.stringContaining("billing_price_mismatch"),
  });
}, CLI_TIMEOUT_MS);

function isolatedApplication({ billingCatalog = true, includeBinding = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), "billing-build-guard-"));
  DIRECTORIES.push(root);
  const appRoot = join(root, "apps", FIXTURE_APP);
  mkdirSync(appRoot, { recursive: true });
  writeJson({ path: join(root, "package.json"), value: { private: true, type: "module" } });
  const manifest = readJson(join(APPLICATION.appRoot, "package.json"));
  manifest.xsaas.id = FIXTURE_APP;
  manifest.xsaas.billingCatalog = billingCatalog;
  writeJson({ path: join(appRoot, "package.json"), value: manifest });
  symlinkSync(join(APPLICATION.repoRoot, "packages"), join(root, "packages"), "dir");
  symlinkSync(join(APPLICATION.repoRoot, "node_modules"), join(root, "node_modules"), "dir");
  const context = resolveApplicationContext({ app: FIXTURE_APP, root });
  cpSync(APPLICATION.catalogRoot, context.catalogRoot, { recursive: true });
  const catalog = readJson(join(context.catalogRoot, "manifest.json"));
  const productSource = catalog.releases.flatMap((release) => release.definitions).find((path) => path.startsWith("products/"));
  if (!productSource) {
    throw new Error("The native catalog needs a product for the billing guard fixture.");
  }
  const productPath = join(context.catalogRoot, productSource);
  const product = readJson(productPath);
  const binding = {
    provider: "stripe", accountId: "acct_fixture", mode: "test",
    productRef: { id: product.id, revision: product.revision },
    productId: "prod_fixture", priceId: "price_fixture", verifiedPrice: { ...product.price },
  };
  const bindingsPath = join(context.appRoot, "catalog-bindings/stripe.json");
  mkdirSync(join(context.appRoot, "catalog-bindings"), { recursive: true });
  writeJson({ path: bindingsPath, value: includeBinding ? [binding] : [] });
  git({ root, args: ["init", "-q"] });
  git({ root, args: ["add", "--", relative(root, context.appRoot)] });
  git({ root, args: ["commit", "-qm", "Publish isolated native catalog and mappings"] });
  return { context, binding, bindingsPath, productPath };
}

function runGuard({ context, baselineRef = "HEAD", preload }) {
  const result = spawnSync(process.execPath, [...(preload ? ["--import", pathToFileURL(preload).href] : []), script], {
    cwd: context.repoRoot,
    env: applicationEnvironment({ context, env: {
      ...process.env,
      BILLING_CATALOG_BASELINE_REF: baselineRef,
      FEATURE_BILLING_CHECKOUT_ENABLED: "false",
      STRIPE_SECRET_KEY: "",
      STRIPE_WEBHOOK_SECRET: "",
    } }),
    encoding: "utf8", timeout: CLI_TIMEOUT_MS,
  });
  expect(result.error).toBeUndefined();
  expect(result.signal).toBeNull();
  return result;
}

function prohibitBillingIO({ context, otherRoot }) {
  const preload = join(context.repoRoot, "billing-io-guard.mjs");
  const logPath = join(context.repoRoot, "billing-io.log");
  const roots = [
    context.catalogRoot, join(context.appRoot, "catalog-bindings"),
    join(otherRoot, "catalog"), join(otherRoot, "catalog-bindings"),
    APPLICATION.catalogRoot, join(APPLICATION.appRoot, "catalog-bindings"),
  ];
  // Record attempts before refusing them, so swallowed errors cannot conceal unexpected I/O.
  writeFileSync(preload, [
    'import fs from "node:fs";',
    'import promises from "node:fs/promises";',
    'import childProcess from "node:child_process";',
    'import { syncBuiltinESMExports } from "node:module";',
    'import { resolve, sep } from "node:path";',
    'import { fileURLToPath } from "node:url";',
    "const roots = " + JSON.stringify(roots) + ";",
    "const logPath = " + JSON.stringify(logPath) + ";",
    'fs.appendFileSync(logPath, "armed\\n");',
    'for (const [target, names] of [[fs, ["readFileSync", "readdirSync", "existsSync", "statSync", "accessSync", "openSync"]], [promises, ["readFile", "readdir", "stat", "access", "open"]]]) {',
    '  for (const name of names) {',
    '    const original = target[name];',
    '    target[name] = function (value, ...args) {',
    '      const path = resolve(value instanceof URL ? fileURLToPath(value) : String(value));',
    '      if (roots.some((root) => path === root || path.startsWith(root + sep))) {',
    '        fs.appendFileSync(logPath, name + "\\n");',
    '        throw new Error("unexpected_billing_io:" + name);',
    '      }',
    '      return Reflect.apply(original, this, [value, ...args]);',
    '    };',
    '  }',
    '}',
    'const execFile = childProcess.execFile;',
    'childProcess.execFile = function (file, ...args) {',
    '  if (file === "git") {',
    '    fs.appendFileSync(logPath, "git\\n");',
    '    throw new Error("unexpected_billing_io:git");',
    '  }',
    '  return Reflect.apply(execFile, this, [file, ...args]);',
    '};',
    'syncBuiltinESMExports();',
    "",
  ].join("\n"));
  return { preload, logPath };
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

function writeJson({ path, value }) {
  writeFileSync(path, JSON.stringify(value));
}

function git({ root, args }) {
  execFileSync("git", [
    "-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid",
    "-c", "commit.gpgsign=false", "-c", "core.hooksPath=/dev/null", ...args,
  ], { cwd: root, encoding: "utf8", timeout: CLI_TIMEOUT_MS, env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" } });
}
