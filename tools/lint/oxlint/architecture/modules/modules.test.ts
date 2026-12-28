/** @aiPurpose Exercise selected module syntax and direct import boundaries through the real Oxlint CLI. */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const OWNER_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER_DIRECTORY, "../../../../..");
const CLI_TIMEOUT_MS = 30000;
const INDEX = "module-index-exports-only";
const CONTRACTS = "module-contracts-declarations-only";
const IMPORTS = "module-public-entry-imports";

const indexCases = [
  { name: "reexport", code: 'export { run } from "./service";' },
  { name: "types", code: 'export type { Input } from "./contracts";' },
  { name: "import-export", code: 'import { run as execute } from "./service"; export { execute };' },
  { name: "import-type", code: 'import type { Input } from "./contracts"; export type { Input };' },
  { name: "pure-function-module", code: 'export { normalize } from "./normalize";' },
  { name: "side-effect", code: 'import "server-only";', invalid: true },
  { name: "star", code: 'export * from "./service";', invalid: true },
  { name: "type-star", code: 'export type * from "./contracts";', invalid: true },
  { name: "namespace", code: 'export * as service from "./service";', invalid: true },
  { name: "namespace-import", code: 'import * as service from "./service";', invalid: true },
  { name: "default-import", code: 'import service from "./service";', invalid: true },
  { name: "default-export", code: 'export { run as default } from "./service";', invalid: true },
  { name: "global-export", code: 'export { fetch };', invalid: true },
  { name: "local-type", code: 'export interface Input {}', invalid: true },
  { name: "local-alias", code: 'export type Input = string;', invalid: true },
  { name: "local-value", code: 'export const version = 1;', invalid: true },
  { name: "local-function", code: 'export function run() {}', invalid: true },
  { name: "factory-call", code: 'createClient();', invalid: true },
  { name: "dynamic", code: 'import("./service");', invalid: true },
  { name: "directive", code: '"use server";', invalid: true },
];
const contractCases = [
  { name: "interface", code: 'export interface Client { send(input: string): Promise<void> }' },
  { name: "alias", code: 'export type State = "ready" | "done";' },
  { name: "type-import", code: 'import type { Input } from "./input";' },
  { name: "inline-type-import", code: 'import { type Input } from "./input";' },
  { name: "type-export", code: 'export type { Input } from "./input";' },
  { name: "inline-type-export", code: 'export { type Input } from "./input";' },
  { name: "type-query", code: 'export type Input = import("./input").Input;' },
  { name: "protocol", code: 'export const STATES = { ready: "ready", done: "done" } as const;' },
  { name: "literals", code: 'export const VALUES = [1, -2, +3, true, null, { unit: "ms" }] as const;' },
  { name: "satisfies", code: 'export const LIMIT = 100 satisfies number;' },
  { name: "side-effect", code: 'import "server-only";', invalid: true },
  { name: "value-import", code: 'import { config } from "./config";', invalid: true },
  { name: "mixed-import", code: 'import { type Input, config } from "./config";', invalid: true },
  { name: "value-export", code: 'export { config } from "./config";', invalid: true },
  { name: "star", code: 'export * from "./config";', invalid: true },
  { name: "function", code: 'export function createClient() {}', invalid: true },
  { name: "declare-function", code: 'export declare function createClient(): void;', invalid: true },
  { name: "class", code: 'export class Client {}', invalid: true },
  { name: "enum", code: 'export enum State { Ready }', invalid: true },
  { name: "let", code: 'export let limit = 100;', invalid: true },
  { name: "ambient-value", code: 'export declare const config: string;', invalid: true },
  { name: "call", code: 'export const config = getConfig();', invalid: true },
  { name: "time", code: 'export const now = Date.now();', invalid: true },
  { name: "random", code: 'export const id = Math.random();', invalid: true },
  { name: "request", code: 'export const result = fetch("/api");', invalid: true },
  { name: "new", code: 'export const error = new Error("failure");', invalid: true },
  { name: "schema", code: 'export const schema = z.string();', invalid: true },
  { name: "member", code: 'export const config = process.env.MODE;', invalid: true },
  { name: "method", code: 'export const values = { run() {} };', invalid: true },
  { name: "getter", code: 'export const values = { get limit() { return 10; } };', invalid: true },
  { name: "spread", code: 'export const values = { ...defaults };', invalid: true },
  { name: "computed", code: 'export const values = { [getKey()]: 1 };', invalid: true },
];
const cases: Fixture[] = [
  ...indexCases.map(({ name, code, invalid }) => ({ file: `src/lib/index-${name}/index.ts`, code, rule: invalid ? INDEX : undefined })),
  ...contractCases.map(({ name, code, invalid }) => ({ file: `src/lib/contract-${name}/contracts.ts`, code, rule: invalid ? CONTRACTS : undefined })),
  { file: "src/consumers/public.ts", code: 'import { run } from "@/lib/notifications/index.ts";' },
  { file: "src/consumers/public-type.ts", code: 'import type { Input } from "@/lib/notifications/index.ts";' },
  { file: "src/consumers/public-relative.ts", code: 'export { run } from "../lib/notifications/index.js";' },
  { file: "src/consumers/public-observation.ts", code: 'import { readPlan } from "@/lib/notifications/observation/index.ts";' },
  { file: "src/consumers/public-observation-relative.ts", code: 'export { readPlan } from "../lib/notifications/observation/index.js";' },
  { file: "src/consumers/private-observation.ts", code: 'import { readPlan } from "@/lib/notifications/observation/read-plan.ts";', rule: IMPORTS },
  { file: "src/lib/notifications/runtime-observation.ts", code: 'import { readPlan } from "./observation/index.ts";' },
  { file: "src/lib/notifications/private-observation.ts", code: 'import { readPlan } from "./observation/read-plan.ts";', rule: IMPORTS },
  { file: "src/lib/notifications/observation/internal.ts", code: 'import { readPlan } from "./read-plan.ts";' },
  { file: "src/lib/notifications/observation/back-index.ts", code: 'import { readPlan } from "./index.ts";', rule: IMPORTS },
  { file: "src/consumers/alias.ts", code: 'import { run } from "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/relative.ts", code: 'import { run } from "../lib/notifications/service";', rule: IMPORTS },
  { file: "src/consumers/normalized.ts", code: 'import { run } from "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/js-extension.ts", code: 'import { run } from "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/types.ts", code: 'import type { Input } from "@/lib/notifications/contracts.ts";', rule: IMPORTS },
  { file: "src/consumers/inline-types.ts", code: 'import { type Input } from "@/lib/notifications/contracts.ts";', rule: IMPORTS },
  { file: "src/consumers/reexport.ts", code: 'export { run } from "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/star-reexport.ts", code: 'export * from "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/reexport-types.ts", code: 'export type { Input } from "@/lib/notifications/contracts.ts";', rule: IMPORTS },
  { file: "src/consumers/type-query.ts", code: 'export type Input = import("@/lib/notifications/contracts.ts").Input;', rule: IMPORTS },
  { file: "src/consumers/dynamic.ts", code: 'export const load = () => import("@/lib/notifications/service.ts");', rule: IMPORTS },
  { file: "src/consumers/template.ts", code: 'export const load = () => import(`@/lib/notifications/service`);', rule: IMPORTS },
  { file: "src/consumers/equals.cts", code: 'import service = require("@/lib/notifications/service.ts");', rule: IMPORTS },
  { file: "src/consumers/type-equals.cts", code: 'import type service = require("@/lib/notifications/service.ts");', rule: IMPORTS },
  { file: "src/consumers/side-effect.ts", code: 'import "@/lib/notifications/service.ts";', rule: IMPORTS },
  { file: "src/consumers/nested.ts", code: 'import { value } from "@/lib/notifications/private";', rule: IMPORTS },
  { file: "src/lib/notifications/internal.ts", code: 'import type { Input } from "./contracts"; import { run } from "./service";' },
  { file: "src/lib/notifications/back-index.ts", code: 'import type { Input } from "./index";', rule: IMPORTS },
  { file: "src/lib/notifications/back-alias.ts", code: 'export { run } from "@/lib/notifications/index.ts";', rule: IMPORTS },
  { file: "src/lib/notifications/back-relative.ts", code: 'import { run } from "../notifications/index.js";', rule: IMPORTS },
  { file: "src/consumers/private.test.ts", code: 'import { run } from "@/lib/notifications/service.ts";' },
  { file: "src/consumers/other-module.ts", code: 'import { run } from "@/lib/notifications-other/service";' },
  { file: "src/consumers/sibling.ts", code: 'import { run } from "@/lib/colliding.ts";' },
  { file: "src/consumers/sibling-directory.ts", code: 'import { run } from "@/lib/colliding/index";' },
  { file: "src/consumers/computed.ts", code: 'export const load = (file: string) => import(file);' },
  { file: "src/consumers/require.cts", code: 'const service = require("@/lib/notifications/service.ts");' },
  { file: "src/api/index.ts", code: 'export const routes = createRoutes();' },
  { file: "src/app/index.ts", code: 'export const runtime = "edge";' },
];

describe("module contracts and public entries through real Oxlint", () => {
  let directory: string;
  let output: LintOutput;

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-zitire-"));
    const files: Record<string, string> = {
      "src/lib/notifications/index.ts": 'export { run } from "./service"; export type { Input } from "./contracts";',
      "src/lib/notifications/service.ts": 'import "server-only"; export function run() {}',
      "src/lib/notifications/contracts.ts": 'export interface Input { value: string }',
      "src/lib/notifications/private/index.ts": 'export { value } from "./value";',
      "src/lib/notifications/private/value.ts": 'export const value = 1;',
      "src/lib/notifications/observation/index.ts": 'export { readPlan } from "./read-plan";',
      "src/lib/notifications/observation/read-plan.ts": 'export function readPlan() { return { sql: "SELECT 1", params: [] }; }',
      "src/lib/colliding.ts": 'export function run() {}',
      "src/lib/colliding/index.ts": 'export { run } from "./service";',
      ...Object.fromEntries(cases.map(({ file, code }) => [file, code])),
    };
    for (const [file, code] of Object.entries(files)) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, code);
    }
    writeFileSync(path.join(directory, "oxlint.json"), JSON.stringify({
      categories: { correctness: "off" },
      jsPlugins: [path.resolve(OWNER_DIRECTORY, "../index.js")],
      rules: { ["project/" + IMPORTS]: ["error", { modules: ["lib/notifications", "lib/notifications/observation", "lib/colliding"] }] },
      overrides: [
        { files: ["**/src/lib/*/index.ts"], rules: { ["project/" + INDEX]: "error" } },
        { files: ["**/src/lib/*/contracts.ts"], rules: { ["project/" + CONTRACTS]: "error" } },
      ],
    }));
    const result = lint([directory]);
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    output = JSON.parse(result.stdout);
  }, CLI_TIMEOUT_MS);

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each(cases)("$file", ({ file, rule }) => {
    const reports = output.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === path.join(directory, file));
    expect(reports.map((diagnostic) => diagnostic.code)).toEqual(rule ? ["project(" + rule + ")"] : []);
  });

  it("reports exactly the selected syntax and direct-edge violations", () => {
    expect(output.diagnostics).toHaveLength(cases.filter(({ rule }) => rule).length);
  });

  it("accepts all legal fixtures through the same CLI", () => {
    const result = lint(cases.filter(({ rule }) => !rule).map(({ file }) => path.join(directory, file)));
    assert.equal(result.error, undefined, result.stderr);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    expect(JSON.parse(result.stdout).diagnostics).toEqual([]);
  }, CLI_TIMEOUT_MS);

  function lint(files: string[]) {
    return spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", ...files,
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS });
  }
});

interface Fixture {
  file: string;
  code: string;
  rule?: string;
}

interface LintOutput {
  diagnostics: { filename: string; code: string; message: string }[];
}
