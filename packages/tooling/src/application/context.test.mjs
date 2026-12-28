import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, test, vi } from "vitest";

import { appAliases, discoverApplications, resolveApplicationContext, resolveSourceSpecifier } from "./context.mjs";
import { applicationEnvironment } from "./launcher.mjs";

const fixtures = [];

afterEach(() => {
  vi.unstubAllEnvs();
  for (const directory of fixtures.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("explicit application selection", () => {
  test("requires selection, validates identity, and rejects traversal and unknown apps", () => {
    const root = workspace();
    vi.stubEnv("XSAAS_APP", undefined);
    expect(() => resolveApplicationContext({ root })).toThrow("no default");
    for (const app of ["../starter", "Starter", "unknown", "starter/host"]) {
      expect(() => resolveApplicationContext({ app, root })).toThrow();
    }
    writeFileSync(path.join(root, "apps/starter/package.json"), JSON.stringify({ xsaas: { id: "other" } }));
    expect(() => resolveApplicationContext({ app: "starter", root })).toThrow("identity");
  });

  test("isolates app inputs, history, generated sources, all build outputs and caches", () => {
    const root = workspace();
    const starter = resolveApplicationContext({ app: "starter", root });
    const example = resolveApplicationContext({ app: "example", root });
    expect(discoverApplications({ root }).map(({ id }) => id)).toEqual(["example", "starter"]);
    for (const field of ["appRoot", "hostRoot", "migrationRoot", "generatedRoot", "outputRoot", "hostOutputRoot", "clientOutputRoot", "adminOutputRoot", "cacheRoot", "localStateRoot", "wranglerConfigPath", "envExamplePath"]) {
      expect(example[field]).not.toBe(starter[field]);
      expect(example[field]).toContain(path.join(root, "apps/example"));
    }
    expect(example.migrationRoot).toBe(path.join(example.databaseRoot, "migrations"));
    expect(Object.isFrozen(example)).toBe(true);
  });

  test("declares unique identities, ports, project names and migration histories across applications", () => {
    const applications = discoverApplications();
    expect(applications.length).toBeGreaterThanOrEqual(3);
    const unique = (values) => new Set(values).size === values.length;
    expect(unique(applications.map(({ id }) => id))).toBe(true);
    expect(unique(applications.map(({ projectName }) => projectName))).toBe(true);
    expect(unique(applications.map(({ migrationRoot }) => migrationRoot))).toBe(true);
    const ports = applications.flatMap(({ id, ports: surfaces }) =>
      Object.entries(surfaces).map(([surface, port]) => ({ id, surface, port })));
    expect(ports.every(({ port }) => Number.isInteger(port) && port > 0)).toBe(true);
    expect(unique(ports.map(({ port }) => port))).toBe(true);
  });

  test("projects explicit billing prerequisites independently of runtime readiness and other apps", () => {
    const root = workspace();
    vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "false");
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    for (const [app, billingCatalog] of [["starter", true], ["example", false]]) {
      const manifestPath = path.join(root, "apps", app, "package.json");
      const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
      manifest.xsaas.billingCatalog = billingCatalog;
      writeFileSync(manifestPath, JSON.stringify(manifest));
      expect(resolveApplicationContext({ app, root }).billingCatalog).toBe(billingCatalog);
    }
    vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "true");
    vi.stubEnv("STRIPE_SECRET_KEY", "test-readiness-does-not-select-source");
    expect(resolveApplicationContext({ app: "starter", root }).billingCatalog).toBe(true);
    expect(resolveApplicationContext({ app: "example", root }).billingCatalog).toBe(false);
  });

  test("allows unrelated sparse contexts but refuses malformed billing prerequisite declarations", () => {
    const root = workspace();
    const manifestPath = path.join(root, "apps/starter/package.json");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    expect(resolveApplicationContext({ app: "starter", root }).billingCatalog).toBeUndefined();
    for (const billingCatalog of [null, "false", "true", 0, 1, [], {}]) {
      manifest.xsaas.billingCatalog = billingCatalog;
      writeFileSync(manifestPath, JSON.stringify(manifest));
      expect(() => resolveApplicationContext({ app: "starter", root })).toThrow("xsaas.billingCatalog must be a boolean");
    }
  });

  test("projects the selected HTTP assembly without changing another application's default", () => {
    const root = workspace();
    const pathToManifest = path.join(root, "apps/example/package.json");
    const manifest = JSON.parse(readFileSync(pathToManifest, "utf8"));
    expect(resolveApplicationContext({ app: "example", root }).httpComposition).toBe("gateway");
    manifest.xsaas.httpComposition = "browser";
    writeFileSync(pathToManifest, JSON.stringify(manifest));
    expect(resolveApplicationContext({ app: "example", root }).httpComposition).toBe("browser");
    expect(resolveApplicationContext({ app: "starter", root }).httpComposition).toBe("gateway");
    manifest.xsaas.httpComposition = null;
    writeFileSync(pathToManifest, JSON.stringify(manifest));
    expect(() => resolveApplicationContext({ app: "example", root })).toThrow("xsaas.httpComposition");
  });

  test("native imports need no shared package discovery in a sparse selected workspace", () => {
    const root = workspace();
    const context = resolveApplicationContext({ app: "example", root });
    rmSync(path.join(root, "packages"), { recursive: true });
    expect(resolveSourceSpecifier({ specifier: "node:fs", context })).toBeUndefined();
    const child = spawnSync(process.execPath, ["--input-type=module", "--eval", 'import { existsSync } from "node:fs"; process.stdout.write(String(existsSync("package.json")));'], {
      cwd: root, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 10_000,
    });
    expect(child.stderr).toBe("");
    expect(child.status).toBe(0);
    expect(child.stdout).toBe("true");
  });

  test("projects the same source path through Vite, TypeScript and native Node", () => {
    const root = workspace();
    const context = resolveApplicationContext({ app: "example", root });
    const aliases = appAliases(context);
    const specifier = "@xsaas/app/config/identity.ts";
    const vite = aliases.vite.find(({ find }) => find.test(specifier));
    const expected = path.join(context.appRoot, "config/identity.ts");
    expect(specifier.replace(vite.find, vite.replacement)).toBe(expected);
    expect(resolveSourceSpecifier({ specifier, context })).toBe(expected);
    expect(aliases.typescript.paths["@xsaas/app/*"]).toEqual([path.join(context.appRoot, "*")]);
    expect(aliases.typescript).not.toHaveProperty("baseUrl");
    expect(Object.values(aliases.typescript.paths).flat().every((target) => path.isAbsolute(target))).toBe(true);
    expect(() => resolveSourceSpecifier({ specifier: "@xsaas/app/../../secret.ts", context })).toThrow("escapes");
  });

  test("Node import, extensionless source imports and import.meta.resolve retain each child selection", () => {
    const root = workspace();
    for (const app of ["starter", "example"]) {
      const context = resolveApplicationContext({ app, root });
      const source = 'import { identity } from "@xsaas/app/config/identity.ts"; import { read } from "@xsaas/fixture/reader.ts"; process.stdout.write(JSON.stringify({ identity, value: read(), resolved: import.meta.resolve("@xsaas/app/config/identity.ts") }));';
      const child = spawnSync(process.execPath, ["--input-type=module", "--eval", source], { cwd: root, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 10_000 });
      expect(child.stderr).toBe("");
      expect(child.status).toBe(0);
      const result = JSON.parse(child.stdout);
      expect(result.identity).toBe(app);
      expect(result.value).toBe("shared");
      expect(result.resolved).toContain(`/apps/${app}/config/identity.ts`);
    }
  });

  test.each(["starter", "example"])("native Node resolves dotted source basenames for %s and preserves native module priority", (app) => {
    const root = workspace();
    const context = resolveApplicationContext({ app, root });
    const source = [
      'import { identity } from "@xsaas/app/config/dotted-reader.ts";',
      'import { dotted, javascript, directory, native } from "@xsaas/fixture/dotted-reader.ts";',
      'process.stdout.write(JSON.stringify({ identity, dotted, javascript, directory, native }));',
    ].join(" ");
    const child = spawnSync(process.execPath, ["--input-type=module", "--eval", source], { cwd: root, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 10_000 });
    expect(child.stderr).toBe("");
    expect(child.status).toBe(0);
    expect(JSON.parse(child.stdout)).toEqual({ identity: app, dotted: "dotted", javascript: "dotted", directory: "directory", native: "native" });
  });

  test.each(["starter", "example"])("native Node dotted fallback refuses explicit missing modules, unselected apps and workspace boundaries for %s", (app) => {
    const root = workspace();
    const context = resolveApplicationContext({ app, root });
    const outside = `${root}-outside.schema.ts`;
    fixtures.push(outside);
    writeFileSync(outside, 'export const value = "outside";');
    const relativeOutside = path.relative(path.join(root, "packages/fixture/src"), outside.slice(0, -3)).split(path.sep).join("/");
    writeFileSync(path.join(root, "packages/fixture/src/outside-reader.ts"), `export { value } from ${JSON.stringify(relativeOutside)};`);
    const other = app === "starter" ? "example" : "starter";
    writeFileSync(path.join(root, "apps", other, "config/other-only.schema.ts"), 'export const value = "unselected";');

    for (const specifier of [
      "@xsaas/fixture/missing-module-reader.ts",
      "@xsaas/fixture/node-modules-reader.ts",
      "@xsaas/fixture/outside-reader.ts",
      "@xsaas/app/config/other-only.schema.ts",
    ]) {
      const child = spawnSync(process.execPath, ["--input-type=module", "--eval", `import ${JSON.stringify(specifier)};`], { cwd: root, env: applicationEnvironment({ context }), encoding: "utf8", timeout: 10_000 });
      expect(child.status).not.toBe(0);
      expect(child.stderr).toContain("ERR_MODULE_NOT_FOUND");
      expect(child.stdout).toBe("");
    }
  });
});

function workspace() {
  const root = mkdtempSync(path.join(tmpdir(), "xsaas-app-context-"));
  fixtures.push(root);
  const files = {
    "package.json": JSON.stringify({ private: true, type: "module" }),
    "packages/fixture/package.json": JSON.stringify({ name: "@xsaas/fixture", type: "module", exports: { "./*": "./src/*" } }),
    "packages/fixture/src/reader.ts": 'export { read } from "./value";',
    "packages/fixture/src/value.ts": 'export function read() { return "shared"; }',
    "packages/fixture/src/dotted-reader.ts": 'export { value as dotted } from "./value.schema"; export { value as javascript } from "./value.schema.js"; export { value as directory } from "./directory.schema"; export { value as native } from "./value.schema.mjs";',
    "packages/fixture/src/value.schema.ts": 'export const value = "dotted";',
    "packages/fixture/src/directory.schema/index.ts": 'export const value = "directory";',
    "packages/fixture/src/value.schema.mjs": 'export const value = "native";',
    "packages/fixture/src/value.schema.mjs.ts": 'export const value = "must-not-replace-native";',
    "packages/fixture/src/missing-module-reader.ts": 'export { value } from "./missing.schema.mjs";',
    "packages/fixture/src/missing.schema.mjs.ts": 'export const value = "must-not-repair-explicit-extension";',
    "packages/fixture/src/node-modules-reader.ts": 'export { value } from "./node_modules/value.schema";',
    "packages/fixture/src/node_modules/value.schema.ts": 'export const value = "must-not-resolve-node-modules";',
  };
  for (const app of ["starter", "example"]) {
    files[`apps/${app}/package.json`] = JSON.stringify({ type: "module", xsaas: { id: app, ports: { host: app === "starter" ? 4310 : 4410 }, migrations: "db/migrations" } });
    files[`apps/${app}/config/identity.ts`] = `export const identity = ${JSON.stringify(app)};`;
    files[`apps/${app}/config/identity.schema.ts`] = `export const identity = ${JSON.stringify(app)};`;
    files[`apps/${app}/config/dotted-reader.ts`] = 'export { identity } from "./identity.schema";';
  }
  for (const [filename, content] of Object.entries(files)) {
    const file = path.join(root, filename);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
  return root;
}
