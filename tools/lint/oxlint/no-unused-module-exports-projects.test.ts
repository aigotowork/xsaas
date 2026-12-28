/** @aiPurpose Keep compiler membership, application namespaces and actual reference consumers distinct. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, utimesSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterEach, expect, test } from "vitest";
import { repositoryEnvironment } from "../../../packages/tooling/src/application/launcher.mjs";
import { noUnusedModuleExportsRule } from "./no-unused-module-exports.js";

const OWNER = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER, "../../..");
const TIMEOUT = 30000;
const directories: string[] = [];

afterEach(() => {
  for (const directory of directories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function fixture() {
  const root = mkdtempSync(path.join(OWNER, ".fixtures-program-roles-"));
  directories.push(root);
  const sources = {
    "packages/shared.ts": "export function onlyB() {} export function idle() {}",
    "packages/bridge.ts": 'export { selected } from "@xsaas/app/config";',
    "apps/a/config.ts": "export const selected = 1; export const idle = 2; export const configured = 3; export const repositoryOnly = 4;",
    "apps/b/config.ts": "export const selected = 5; export const idle = 6; export const configured = 7; export const repositoryOnly = 8;",
    "packages/configured-test.ts": 'import { configured } from "@xsaas/app/config"; void configured;',
    "apps/a/main.ts": 'import { selected } from "../../packages/bridge"; void selected;',
    "apps/b/main.ts": 'import { selected } from "../../packages/bridge"; import { onlyB } from "../../packages/shared"; import { nativeHelper } from "../../tools/native.mjs"; void selected; onlyB(); nativeHelper();',
    "apps/b/private.ts": "export const forbidden = 1;",
    "tools/native.mjs": "export function nativeHelper() {} export function idle() {}",
    "tools/neutral.mjs": 'import { repositoryOnly } from "@xsaas/app/config"; import { forbidden } from "../apps/b/private.ts"; void repositoryOnly; void forbidden;',
  };
  for (const [file, source] of Object.entries(sources)) {
    mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    writeFileSync(path.join(root, file), source);
  }
  for (const app of ["a", "b"]) {
    writeFileSync(path.join(root, `apps/${app}/tsconfig.json`), JSON.stringify({
      compilerOptions: { module: "ESNext", moduleResolution: "Bundler", paths: { "@xsaas/app/*": ["./*"] } },
      include: app === "a" ? ["*.ts", "../../packages/*.ts"] : ["*.ts"],
    }));
  }
  writeFileSync(path.join(root, "tsconfig.maintenance.json"), JSON.stringify({ compilerOptions: { allowJs: true, noEmit: true, paths: {} }, files: ["tools/native.mjs", "tools/neutral.mjs"] }));
  const roles = {
    "apps/a/tsconfig.json": { kind: "application", namespace: "apps/a" },
    "apps/b/tsconfig.json": { kind: "application", namespace: "apps/b" },
    "tsconfig.maintenance.json": { kind: "repository" },
  };
  writeFileSync(path.join(root, ".fallowrc.jsonc"), JSON.stringify({ resolve: { programContexts: roles } }));
  writeFileSync(path.join(root, "tsconfig.json"), JSON.stringify({ files: [], references: Object.keys(roles).map((file) => ({ path: file })) }));
  return root;
}

function lint({ root, project = "tsconfig.json" }: { root: string; project?: string }) {
  writeFileSync(path.join(root, "oxlint.json"), JSON.stringify({
    categories: { correctness: "off" }, jsPlugins: [path.join(OWNER, "index.js")],
    rules: { "project/no-unused-module-exports": ["error", { rootDir: root, project, programContexts: ".fallowrc.jsonc" }] },
  }));
  const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
    "--config", path.join(root, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", ...["apps", "packages", "tools"].map((file) => path.join(root, file)),
  ], { cwd: REPOSITORY, encoding: "utf8", timeout: TIMEOUT, env: repositoryEnvironment({ root: REPOSITORY }) });
  assert.ifError(result.error);
  return result;
}

test.each([false, true])("root repository program does not erase shared targets or borrow app aliases (reverse=%s)", (reverse) => {
  const root = fixture();
  if (reverse) {
    const file = path.join(root, "tsconfig.json");
    const config = JSON.parse(readFileSync(file, "utf8"));
    config.references.reverse();
    writeFileSync(file, JSON.stringify(config));
  }
  const result = lint({ root });
  assert.equal(result.status, 1, result.stdout + result.stderr);
  const output: LintOutput = JSON.parse(result.stdout);
  expect(unusedNames({ root, output, file: "packages/shared.ts" })).toEqual(["idle"]);
  expect(unusedNames({ root, output, file: "tools/native.mjs" })).toEqual(["idle"]);
  expect(unusedNames({ root, output, file: "packages/bridge.ts" })).toEqual([]);
  expect(unusedNames({ root, output, file: "apps/a/config.ts" })).toEqual(["idle", "repositoryOnly"]);
  expect(unusedNames({ root, output, file: "apps/b/config.ts" })).toEqual(["idle", "repositoryOnly"]);
  expect(unusedNames({ root, output, file: "apps/b/private.ts" })).toEqual(["forbidden"]);
  expect(output.diagnostics).toHaveLength(7);
  expect(output.diagnostics.every(({ code }) => code === "project(no-unused-module-exports)")).toBe(true);
}, TIMEOUT);

test("single-selected and neutral analyses retain their own reference consumers", () => {
  const root = fixture();
  const application = lint({ root, project: "apps/a/tsconfig.json" });
  assert.equal(application.status, 1, application.stdout + application.stderr);
  expect(unusedNames({ root, output: JSON.parse(application.stdout), file: "packages/shared.ts" })).toEqual(["idle", "onlyB"]);
  const repository = lint({ root, project: "tsconfig.maintenance.json" });
  assert.equal(repository.status, 1, repository.stdout + repository.stderr);
  expect(unusedNames({ root, output: JSON.parse(repository.stdout), file: "tools/native.mjs" })).toEqual(["idle", "nativeHelper"]);
}, TIMEOUT * 2);

test("annotation changes invalidate the existing rule cache and incomplete maps cannot fall back", () => {
  const root = fixture();
  const reports: string[] = [];
  const context = { filename: path.join(root, "packages/shared.ts"), options: [{ rootDir: root, programContexts: ".fallowrc.jsonc" }], report: (report: { message: string }) => reports.push(report.message) };
  const declaration = { declaration: { type: "FunctionDeclaration", id: { name: "onlyB" } } };
  noUnusedModuleExportsRule.create(context).ExportNamedDeclaration?.(declaration);
  expect(reports).toEqual([]);
  const map = path.join(root, ".fallowrc.jsonc");
  const config = JSON.parse(readFileSync(map, "utf8"));
  delete config.resolve.programContexts["apps/b/tsconfig.json"];
  writeFileSync(map, JSON.stringify(config));
  utimesSync(map, new Date(), new Date(Date.now() + 2000));
  expect(() => noUnusedModuleExportsRule.create(context)).toThrow("exact declared solution");
  const solution = path.join(root, "tsconfig.json");
  const descriptor = JSON.parse(readFileSync(solution, "utf8"));
  descriptor.references = descriptor.references.filter(({ path: file }: { path: string }) => file !== "apps/b/tsconfig.json");
  writeFileSync(solution, JSON.stringify(descriptor));
  utimesSync(solution, new Date(), new Date(Date.now() + 2000));
  noUnusedModuleExportsRule.create(context).ExportNamedDeclaration?.(declaration);
  expect(reports).toHaveLength(1);
  expect(reports[0]).toContain('Export "onlyB"');
}, TIMEOUT);

test("explicit roles reject repository namespaces, overlaps, extra programs and symlink aliases", () => {
  const root = fixture();
  const file = path.join(root, ".fallowrc.jsonc");
  const original = JSON.parse(readFileSync(file, "utf8"));
  symlinkSync(path.join(root, "apps/a"), path.join(root, "alias"));
  const invalid = [
    { ...original.resolve.programContexts, "tsconfig.maintenance.json": { kind: "repository", namespace: "." } },
    { ...original.resolve.programContexts, "apps/b/tsconfig.json": { kind: "application", namespace: "apps" } },
    { ...original.resolve.programContexts, "apps/a/tsconfig.json": { kind: "application", namespace: "alias" } },
    { ...original.resolve.programContexts, "tsconfig.json": { kind: "repository" } },
  ];
  for (const programContexts of invalid) {
    writeFileSync(file, JSON.stringify({ resolve: { programContexts } }));
    const result = lint({ root });
    expect(result.status).not.toBe(0);
    expect(result.stdout + result.stderr).toMatch(/program context|Program context|namespaces/u);
  }
}, TIMEOUT * 4);

function unusedNames({ root, output, file }: { root: string; output: LintOutput; file: string }) {
  return output.diagnostics.filter(({ filename }) => path.resolve(REPOSITORY, filename) === path.join(root, file))
    .map(({ message }) => /Export "([^"]+)"/u.exec(message)?.[1]).sort();
}

interface LintOutput {
  diagnostics: { filename: string; code: string; message: string }[];
}
