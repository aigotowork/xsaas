/** @aiPurpose Verify native export usage and signature-reachable public types with real TypeScript analysis and Oxlint. */
import { spawnSync } from "node:child_process";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createStorybookAliases } from "../../storybook/aliases.ts";
import { createStorybookModuleResolver } from "./no-unused-module-exports-ast.js";
import { appAliases, resolveApplicationContext, resolveSourceSpecifier } from "../../../packages/tooling/src/application/context.mjs";
import { repositoryEnvironment } from "../../../packages/tooling/src/application/launcher.mjs";

const OWNER_DIRECTORY = fileURLToPath(new URL(".", import.meta.url));
const REPOSITORY = path.resolve(OWNER_DIRECTORY, "../../..");
const CLI_TIMEOUT_MS = 30000;

describe("unused module exports through real TypeScript and Oxlint", () => {
  let directory: string;
  let output: LintOutput;
  const files: Record<string, string> = {
    "apps/starter/host/src/app/.well-known/change-password/route.ts": 'import { getChangePasswordPath } from "@xsaas/saas-server/modules/public-site/index.ts"; export function GET() { return new Response(null, { status: 302, headers: { Location: getChangePasswordPath() } }); }',
    "apps/starter/host/src/app/.well-known/security.txt/route.ts": 'import { buildSecurityTxt } from "@xsaas/saas-server/modules/public-site/index.ts"; export function GET() { return new Response(buildSecurityTxt()); }',
    "packages/saas-server/src/modules/public-site/index.ts": 'export { buildSecurityTxt, getChangePasswordPath, unusedDiscovery } from "./discovery.ts";',
    "packages/saas-server/src/modules/public-site/discovery.ts": 'export function getChangePasswordPath() { return "/reset-password"; } export function buildSecurityTxt() { return "Contact: https://example.test/feedback"; } export function unusedDiscovery() { return "unused"; }',
    "src/alias-consumer.ts": 'import { used } from "@fixture/alias-target"; void used;',
    "src/alias-target.ts": 'export const used = 1; export const unused = 2;',
    "src/consumer.ts": 'import { run as execute, client, query, generic } from "./module"; import { local } from "./local"; import { top } from "./chained"; import { star } from "./star"; import * as ns from "./namespace"; import type { Referenced } from "./type-only"; execute({ value: "ok" }); void client; void query; void generic; void local; void top; void star; void ns.used; export const referenced: Referenced | null = null;',
    "scripts/require-consumer.cjs": 'const { used: named } = require("../src/require-only"); const namespace = require("../src/require-only"); void named; void namespace.selected;',
    "src/require-only.ts": 'export const used = 1; export const selected = 2; export const unused = 3;',
    "src/inline-type-consumer.ts": 'type Inline = import("./inline-type").Selected; type Nested = import("./missing").Outer<import("./nested-inline").Reachable>; void import("./dynamic-target");',
    "src/inline-type.ts": 'export interface Selected {} export interface Dead {}',
    "src/nested-inline.ts": 'export interface Reachable {} export interface Dead {}',
    "src/dynamic-target.ts": 'export const loaded = 1; export interface TypeOnly {}',
    "src/module/index.ts": 'export { run, client, query, generic } from "./service"; export type { Command, Result, Item, Client, ErrorCode, QueryResult, Shadowed, Isolated, UnusedWrapper, BodyOnly } from "./contracts";',
    "src/module/service.ts": 'import type { Command, Result, Client, BodyOnly } from "./contracts"; import type * as Contracts from "./contracts"; export function run(input: Command): Result { const internal: BodyOnly | null = null; return { items: [input] }; } export const client: Client = { run }; export function query(): Contracts.QueryResult { return { value: "ok" }; } export function generic<Shadowed>(input: Shadowed): Shadowed { return input; }',
    "src/module/contracts.ts": '/** @see {@link ErrorCode} for the thrown error code. */ export interface Command { value: string } export interface Result { items: Item[] } export interface Item extends Command {} export interface Client { run(input: Command): Result } export type ErrorCode = "unavailable"; export interface QueryResult { value: string } export interface Shadowed {} export interface Isolated {} export interface UnusedWrapper { command: Command } export interface BodyOnly {}',
    "src/local.ts": 'interface Nested { value: string } export interface LocalInput { nested: Nested } function implementation(input: LocalInput): Nested { return input.nested; } export { implementation as local }; export interface Dead {}',
    "src/chained/index.ts": 'export { top } from "./bridge"; export type { Original as PublicInput } from "./contracts";',
    "src/chained/bridge.ts": 'export { implementation as top } from "./service";',
    "src/chained/service.ts": 'import type { Original as Input } from "./contracts"; export function implementation(input: Input): void {}',
    "src/chained/contracts.ts": 'export interface Original { value: string }',
    "src/dead/index.ts": 'export { unused } from "./service"; export type { DeadInput } from "./contracts";',
    "src/dead/service.ts": 'import type { DeadInput } from "./contracts"; export function unused(input: DeadInput): void {}',
    "src/dead/contracts.ts": 'export interface DeadInput {}',
    "src/unrelated/index.ts": 'export type { Command } from "../module/contracts";',
    "src/namespace.ts": 'export const used = 1; export const unused = 2;',
    "src/type-only.ts": 'export interface Referenced {} export interface Unreferenced {}',
    "src/value-only/index.ts": 'export { operation } from "./service"; export type { PrivateType } from "./contracts";',
    "src/value-only/service.ts": 'export function operation(): void {}',
    "src/value-only/contracts.ts": 'export interface PrivateType {}',
    "src/bare-types.ts": 'export const unusedValue = 1; export interface Shape {}',
    "src/bare-types-consumer.ts": 'import type * as Bare from "./bare-types"; export type Projection = Bare.Shape;',
    "src/star/index.ts": 'export * from "./service"; export type { StarInput } from "./contracts";',
    "src/star/service.ts": 'import type { StarInput } from "./contracts"; export function star(input: StarInput): void {}',
    "src/star/contracts.ts": 'export interface StarInput {}',
    "src/transitive-consumer.ts": 'import { selected } from "./star-chain/app"; import type { RegistrationSource, SelectedType } from "./star-chain/app"; import { cycleValue } from "./star-cycle/first"; void selected; void cycleValue; type Source = RegistrationSource; type Selection = SelectedType;',
    "src/star-chain/app.ts": 'export * from "./schema";',
    "src/star-chain/schema.ts": 'export * from "./leaf"; export * from "./unrelated"; export type * from "./types";',
    "src/star-chain/leaf.ts": 'export const selected = 1; export const unusedValue = 2; export type RegistrationSource = "portal"; export interface UnusedType {}',
    "src/star-chain/types.ts": 'export interface SelectedType {} export interface UnusedTypeOnly {} export const runtimeValue = 1;',
    "src/star-chain/unrelated.ts": 'export const unrelatedValue = 1; export interface UnrelatedType {}',
    "src/star-cycle/first.ts": 'export * from "./second";',
    "src/star-cycle/second.ts": 'export * from "./first"; export * from "./leaf";',
    "src/star-cycle/leaf.ts": 'export const cycleValue = 1; export const unusedCycleValue = 2; export interface UnusedCycleType {}',
    "scripts/generate.mjs": 'import { createServer as startServer } from "vite"; const server = await startServer(); const { loaded } = await server.ssrLoadModule("/src/tool-loaded.ts", { fixStacktrace: false }); loaded(); const decoy = { ssrLoadModule() {} }; decoy.ssrLoadModule("/src/loader-decoy.ts"); const unawaited = startServer(); unawaited.ssrLoadModule("/src/unawaited-target.ts"); const computed = "/src/computed-target.ts"; server.ssrLoadModule(computed);',
    "src/tool-loaded.ts": 'export function loaded() {} export interface NotLoadedType {}',
    "src/loader-decoy.ts": 'export const unused = 1;',
    "src/unawaited-target.ts": 'export const unused = 1;',
    "src/computed-target.ts": 'export const unused = 1;',
    "src/glob-consumer.ts": 'void import.meta.glob("./discovered/*.ts", { eager: true, import: "databaseQueries" }); void import.meta.glob(["./glob-namespace/*.ts", "!./glob-namespace/skip.ts"]); const decoy = { glob() {} }; decoy.glob("./glob-decoy.ts"); const computed = "./glob-computed.ts"; void import.meta.glob(computed);',
    "src/discovered/query.ts": 'export const databaseQueries = []; export const unused = 1; export interface TypeOnly {}',
    "src/glob-namespace/query.ts": 'export const loaded = 1; export interface TypeOnly {}',
    "src/glob-namespace/skip.ts": 'export const unused = 1;',
    "src/glob-decoy.ts": 'export const unused = 1;',
    "src/glob-computed.ts": 'export const unused = 1;',
    "src/db/drizzle.config.ts": 'import { defineConfig as nativeConfig } from "drizzle-kit"; export default nativeConfig({ schema: ["./schema.ts", "./selected/*.ts", "!./selected/skip.ts"], dialect: "sqlite" });',
    "src/db/schema.ts": 'export { table } from "./leaf"; export type { TypeOnly } from "./leaf";',
    "src/db/leaf.ts": 'export const table = {}; export const idle = 1; export interface TypeOnly {}',
    "src/db/selected/table.ts": 'export const table = {}; export interface TypeOnly {}',
    "src/db/selected/skip.ts": 'export const unused = 1;',
    "src/db/private.ts": 'export const unused = 1;',
    "src/decoy-db/drizzle.config.ts": 'import { defineConfig } from "unrelated"; export default defineConfig({ schema: "./schema.ts" });',
    "src/decoy-db/schema.ts": 'export const unused = 1;',
    "src/computed-db/drizzle.config.ts": 'import { defineConfig } from "drizzle-kit"; const settings = {}; export default defineConfig({ schema: "./schema.ts", ...settings });',
    "src/computed-db/schema.ts": 'export const unused = 1;',
    "src/plugin/rule.ts": 'export const rule = {};',
    "src/plugin/index.ts": 'import { rule } from "./rule"; export { rule } from "./rule"; export default { rules: { rule } };',
    "src/plugin/consumer.ts": 'import plugin from "./index"; void plugin;',
  };
  const expected: Record<string, string[]> = {
    "apps/starter/host/src/app/.well-known/change-password/route.ts": [],
    "apps/starter/host/src/app/.well-known/security.txt/route.ts": [],
    "packages/saas-server/src/modules/public-site/index.ts": ["unusedDiscovery"],
    "packages/saas-server/src/modules/public-site/discovery.ts": ["unusedDiscovery"],
    "src/alias-consumer.ts": [],
    "src/alias-target.ts": ["unused"],
    "src/consumer.ts": ["referenced"],
    "scripts/require-consumer.cjs": [],
    "src/require-only.ts": ["unused"],
    "src/inline-type-consumer.ts": [],
    "src/inline-type.ts": ["Dead"],
    "src/nested-inline.ts": ["Dead"],
    "src/dynamic-target.ts": ["TypeOnly"],
    "src/module/index.ts": ["BodyOnly", "Isolated", "Shadowed", "UnusedWrapper"],
    "src/module/service.ts": [],
    "src/module/contracts.ts": ["Isolated", "Shadowed", "UnusedWrapper"],
    "src/local.ts": ["Dead"],
    "src/chained/index.ts": [],
    "src/chained/bridge.ts": [],
    "src/chained/service.ts": [],
    "src/chained/contracts.ts": [],
    "src/dead/index.ts": ["DeadInput", "unused"],
    "src/dead/service.ts": ["unused"],
    "src/dead/contracts.ts": [],
    "src/unrelated/index.ts": ["Command"],
    "src/namespace.ts": ["unused"],
    "src/type-only.ts": ["Unreferenced"],
    "src/value-only/index.ts": ["PrivateType", "operation"],
    "src/value-only/service.ts": ["operation"],
    "src/value-only/contracts.ts": ["PrivateType"],
    "src/bare-types.ts": ["unusedValue"],
    "src/bare-types-consumer.ts": ["Projection"],
    "src/star/index.ts": [],
    "src/star/service.ts": [],
    "src/star/contracts.ts": [],
    "src/transitive-consumer.ts": [],
    "src/star-chain/app.ts": [],
    "src/star-chain/schema.ts": [],
    "src/star-chain/leaf.ts": ["UnusedType", "unusedValue"],
    "src/star-chain/types.ts": ["UnusedTypeOnly", "runtimeValue"],
    "src/star-chain/unrelated.ts": ["UnrelatedType", "unrelatedValue"],
    "src/star-cycle/first.ts": [],
    "src/star-cycle/second.ts": [],
    "src/star-cycle/leaf.ts": ["UnusedCycleType", "unusedCycleValue"],
    "scripts/generate.mjs": [],
    "src/tool-loaded.ts": ["NotLoadedType"],
    "src/loader-decoy.ts": ["unused"],
    "src/unawaited-target.ts": ["unused"],
    "src/computed-target.ts": ["unused"],
    "src/glob-consumer.ts": [],
    "src/discovered/query.ts": ["TypeOnly", "unused"],
    "src/glob-namespace/query.ts": ["TypeOnly"],
    "src/glob-namespace/skip.ts": ["unused"],
    "src/glob-decoy.ts": ["unused"],
    "src/glob-computed.ts": ["unused"],
    "src/db/drizzle.config.ts": [],
    "src/db/schema.ts": ["TypeOnly"],
    "src/db/leaf.ts": ["TypeOnly", "idle"],
    "src/db/selected/table.ts": ["TypeOnly"],
    "src/db/selected/skip.ts": ["unused"],
    "src/db/private.ts": ["unused"],
    "src/decoy-db/drizzle.config.ts": [],
    "src/decoy-db/schema.ts": ["unused"],
    "src/computed-db/drizzle.config.ts": [],
    "src/computed-db/schema.ts": ["unused"],
    "src/plugin/rule.ts": [],
    "src/plugin/index.ts": ["rule"],
    "src/plugin/consumer.ts": [],
  };

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-zitire-unused-"));
    for (const [file, code] of Object.entries(files)) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, code);
    }
    writeFileSync(path.join(directory, "tsconfig.json"), JSON.stringify({
      compilerOptions: { target: "ESNext", module: "ESNext", moduleResolution: "Bundler", strict: true, paths: { "@fixture/*": ["./src/*"], "@xsaas/saas-server/*": ["./packages/saas-server/src/*"] } },
      include: ["src/**/*.ts", "packages/**/*.ts", "apps/starter/host/src/app/.well-known/**/*.ts"],
    }));
    writeFileSync(path.join(directory, "oxlint.json"), JSON.stringify({
      categories: { correctness: "off" }, jsPlugins: [path.join(OWNER_DIRECTORY, "index.js")],
      rules: { "project/no-unused-module-exports": ["error", { rootDir: directory, entryFiles: ["scripts/generate.mjs", "scripts/require-consumer.cjs"] }] },
    }));
    const result = lint([path.join(directory, "src"), path.join(directory, "packages")]);
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    output = JSON.parse(result.stdout);
  }, CLI_TIMEOUT_MS);

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each(Object.keys(files))("%s", (file) => {
    const diagnostics = output.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === path.join(directory, file));
    expect(diagnostics.map((diagnostic) => /Export "([^"]+)"/.exec(diagnostic.message)?.[1]).sort()).toEqual(expected[file].toSorted());
    expect(diagnostics.every((diagnostic) => diagnostic.code === "project(no-unused-module-exports)")).toBe(true);
  });

  it("rejects every isolated export without exempting all public types", () => {
    expect(output.diagnostics).toHaveLength(Object.values(expected).reduce((count, names) => count + names.length, 0));
  });

  it("accepts the legal signature and chained entry fixtures independently", () => {
    const result = lint(Object.keys(expected).filter((file) => expected[file].length === 0).map((file) => path.join(directory, file)));
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stdout + result.stderr);
    expect(JSON.parse(result.stdout).diagnostics).toEqual([]);
  }, CLI_TIMEOUT_MS);

  it("records native API evidence and phase durations for each analysis", () => {
    const timingDirectory = path.join(directory, "timing");
    const reports = readdirSync(timingDirectory).filter((filename) => filename.startsWith("unused-exports-"));
    expect(reports).toHaveLength(2);
    for (const filename of reports) {
      const report: AnalysisTiming = JSON.parse(readFileSync(path.join(timingDirectory, filename), "utf8"));
      expect(report.files).toBe(Object.keys(files).length);
      expect(Object.keys(report.phases)).toEqual(["configAndDiscoveryMs", "programMs", "sourceFilesMs", "moduleResolutionMs", "graphAnalysisMs"]);
      expect(Object.values(report.phases).every((duration) => duration >= 0)).toBe(true);
      expect(report.timing.enabled).toBe(true);
      expect(report.timing.totals.requestCount).toBeGreaterThan(0);
    }
  });

  function lint(filenames: string[]) {
    return spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", ...filenames,
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS, env: { ...repositoryEnvironment({ root: REPOSITORY }), TS_API_TIMING_DIR: path.join(directory, "timing") } });
  }
});

describe("unused exports across native solution projects", () => {
  let directory: string;

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-solution-"));
    const sources = {
      "packages/shared.ts": "export function onlySecond() {} export function prepared() {} export function unused() {}",
      "packages/bridge.ts": 'export { selected } from "@xsaas/app/config";',
      "apps/first/config.ts": "export const selected = 1; export const unused = 2;",
      "apps/second/config.ts": "export const selected = 3; export const unused = 4;",
      "apps/first/entry.ts": 'import { selected } from "../../packages/bridge"; void selected;',
      "apps/second/entry.ts": 'import { selected } from "../../packages/bridge"; import { onlySecond } from "../../packages/shared"; void selected; onlySecond();',
      "apps/second/prepare.mjs": 'import { prepared } from "../../packages/shared.ts"; prepared();',
    };
    for (const [file, code] of Object.entries(sources)) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, code);
    }
    for (const app of ["first", "second"]) {
      writeFileSync(path.join(directory, "apps", app, "tsconfig.json"), JSON.stringify({
        compilerOptions: { target: "ESNext", module: "ESNext", moduleResolution: "Bundler", paths: { "@xsaas/app/*": ["./*"] } },
        include: app === "first" ? ["*.ts", "../../packages/**/*.ts"] : ["*.ts"],
      }));
    }
    writeFileSync(path.join(directory, "tsconfig.json"), JSON.stringify({
      files: [], references: [{ path: "./apps/first" }, { path: "./apps/second/tsconfig.json" }],
    }));
  });

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each([
    { project: "tsconfig.json", sharedUnused: ["unused"], selectedApps: ["first", "second"] },
    { project: "apps/first/tsconfig.json", sharedUnused: ["onlySecond", "prepared", "unused"], selectedApps: ["first"] },
  ])("preserves exact alias resolution and unused siblings in $project", ({ project, sharedUnused, selectedApps }) => {
    const config = path.join(directory, "oxlint.json");
    writeFileSync(config, JSON.stringify({
      categories: { correctness: "off" }, jsPlugins: [path.join(OWNER_DIRECTORY, "index.js")],
      rules: { "project/no-unused-module-exports": ["error", { rootDir: directory, project, entryFiles: project === "tsconfig.json" ? ["apps/second/prepare.mjs"] : [] }] },
    }));
    const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", config, "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", path.join(directory, "packages"), path.join(directory, "apps"),
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS, env: repositoryEnvironment({ root: REPOSITORY }) });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    const output: LintOutput = JSON.parse(result.stdout);
    const names = (file: string) => output.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === path.join(directory, file))
      .map((diagnostic) => /Export "([^"]+)"/.exec(diagnostic.message)?.[1]).sort();
    expect(names("packages/shared.ts")).toEqual(sharedUnused);
    expect(names("packages/bridge.ts")).toEqual([]);
    for (const app of selectedApps) {
      expect(names(`apps/${app}/config.ts`)).toEqual(["unused"]);
    }
    expect(output.diagnostics).toHaveLength(sharedUnused.length + selectedApps.length);
    expect(output.diagnostics.every((diagnostic) => diagnostic.code === "project(no-unused-module-exports)")).toBe(true);
  }, CLI_TIMEOUT_MS);
});

describe("unused exports through the native Storybook host relation", () => {
  let directory: string;
  let output: LintOutput;
  let selectedFiles: string[];
  const aliasContracts = [
    { source: "@xsaas/app/generated/browser/workspaces.ts", names: ["getTeamApiKeysAction"] },
    { source: "@xsaas/app/generated/browser/mail-admin.ts", names: ["adminDeleteMailContentAction", "adminRetryMailWorkAction"] },
    { source: "@xsaas/saas-server/composition/identity/native-identity.ts", names: ["createApplicationNativeIdentityAdministration"] },
    { source: "@xsaas/saas-server/composition/identity/index.ts", names: ["createApplicationAccountBanAdministration", "createApplicationUserCredentialAdministration"] },
    { source: "@xsaas/saas-server/composition/analytics/commerce.ts", names: ["createApplicationCommerceAnalytics"] },
    { source: "@xsaas/saas-vinext/i18n/server.ts", names: ["getLocale", "getMessages", "translateMessage"] },
    { source: "@xsaas/saas-server/modules/identity/auth/client.ts", names: ["authClient"] },
    { source: "@prisma/studio-core/data/bff", names: ["createStudioBFFClient"] },
    { source: "@marsidev/react-turnstile", names: ["Turnstile"] },
  ];
  const application = resolveApplicationContext();
  function resolveSource({ specifier }: { specifier: string }) {
    return resolveSourceSpecifier({ specifier, context: application });
  }
  const { aliases, resolveStorybookEffect } = createStorybookAliases({ resolveSource });
  const storybookAliases = aliases();
  const collector = path.join(application.hostRoot, "src/app/[locale]/_components/runtime/analytics/browser/collector-runtime.ts");
  const browserReadConsumers = [
    "@xsaas/saas-client/features/dashboard/teams/[teamSlug]/_components/team-api-keys.tsx",
    "@xsaas/saas-admin/features/mail/operations/email-work-form.tsx",
  ].map((specifier) => {
    const filename = resolveSourceSpecifier({ specifier, context: application });
    assert.ok(filename, specifier);
    return filename;
  });
  const tagPreview = fileURLToPath(new URL("../../storybook/mocks/google-tag.ts", import.meta.url));
  const preferencesPreview = fileURLToPath(new URL("../../storybook/mocks/preferences.ts", import.meta.url));
  const targets = aliasContracts.map(({ source, names }) => {
    const alias = storybookAliases.find(({ find }) => find instanceof RegExp && find.test(source));
    assert.ok(alias, source);
    return { source, filename: source.replace(alias.find, alias.replacement), names };
  });

  beforeAll(() => {
    directory = mkdtempSync(path.join(OWNER_DIRECTORY, ".fixtures-storybook-unused-"));
    const fixtureFiles = {
      "src/consumer.ts": `
import { createApplicationNativeIdentityAdministration } from "@xsaas/saas-server/composition/identity/native-identity.ts";
import { createApplicationAccountBanAdministration, createApplicationUserCredentialAdministration } from "@xsaas/saas-server/composition/identity/index.ts";
import { createApplicationCommerceAnalytics } from "@xsaas/saas-server/composition/analytics/commerce.ts";
import { getMessages } from "@xsaas/saas-vinext/i18n/server.ts";
import * as auth from "@xsaas/saas-server/modules/identity/auth/client.ts";
import { createStudioBFFClient } from "@prisma/studio-core/data/bff";
const { translateMessage } = require("@xsaas/saas-vinext/i18n/server.ts");
const translations = require("@xsaas/saas-vinext/i18n/server.ts");
void translations.getLocale;
void auth.authClient;
void [createApplicationNativeIdentityAdministration, createApplicationAccountBanAdministration, createApplicationUserCredentialAdministration, createApplicationCommerceAnalytics, getMessages, createStudioBFFClient, translateMessage];
void import("@marsidev/react-turnstile");`,
      "src/lib/auth/client.ts": "export const authClient = {}; export const productionOnly = 1;",
      "src/plain-consumer.ts": 'import { authClient } from "./lib/auth/client.ts"; void authClient;',
      "src/type-only-consumer.ts": 'import type { setUserLocaleAction } from "@xsaas/app/generated/actions/preferences.ts"; type Action = typeof setUserLocaleAction;',
      "src/unconsumed.preview.ts": "export const unusedPreviewValue = 1; export interface UnusedPreviewType {}",
    };
    for (const [file, code] of Object.entries(fixtureFiles)) {
      const filename = path.join(directory, file);
      mkdirSync(path.dirname(filename), { recursive: true });
      writeFileSync(filename, code);
    }
    selectedFiles = [...Object.keys(fixtureFiles).map((file) => path.join(directory, file)),
      ...targets.map(({ filename }) => filename), ...browserReadConsumers, collector, tagPreview, preferencesPreview];
    writeFileSync(path.join(directory, "tsconfig.json"), JSON.stringify({
      compilerOptions: { target: "ESNext", module: "ESNext", moduleResolution: "Bundler", strict: true, jsx: "react-jsx", paths: { ...appAliases(application).typescript.paths, "@/*": ["./src/*"] } },
      files: selectedFiles, include: [],
    }));
    writeFileSync(path.join(directory, "oxlint.json"), JSON.stringify({
      categories: { correctness: "off" }, jsPlugins: [path.join(OWNER_DIRECTORY, "index.js")],
      rules: { "project/no-unused-module-exports": ["error", { rootDir: directory }] },
    }));
    const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
      "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", ...selectedFiles,
    ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS, env: repositoryEnvironment({ root: REPOSITORY }) });
    assert.ifError(result.error);
    assert.equal(result.status, 1, result.stdout + result.stderr);
    output = JSON.parse(result.stdout);
  }, CLI_TIMEOUT_MS);

  afterAll(() => {
    if (directory) {
      rmSync(directory, { recursive: true, force: true });
    }
  });

  it.each(targets)("credits actual selected exports in $filename", ({ filename, names }) => {
    const unused = unusedNames(filename);
    for (const name of names) {
      expect(unused).not.toContain(name);
    }
  });

  it("credits the actual relative collector transport replacement", () => {
    expect(unusedNames(tagPreview)).not.toContain("clearBrowserTagCookies");
    expect(unusedNames(tagPreview)).not.toContain("createBrowserTag");
  });

  it("preserves ordinary named consumers and unrelated exports in the same replacement", () => {
    expect(unusedNames(path.join(directory, "src/lib/auth/client.ts"))).toEqual(["productionOnly"]);
    const authPreview = targets.find(({ names }) => names.includes("authClient"));
    assert.ok(authPreview);
    expect(unusedNames(authPreview.filename)).toContain("resetAuthClient");
  });

  it("does not credit runtime aliases from type-only imports or unrelated preview files", () => {
    expect(unusedNames(preferencesPreview)).toContain("setUserLocaleAction");
    expect(unusedNames(path.join(directory, "src/unconsumed.preview.ts"))).toEqual(["UnusedPreviewType", "unusedPreviewValue"]);
    expect(output.diagnostics.every((diagnostic) => diagnostic.code === "project(no-unused-module-exports)")).toBe(true);
  });

  it("retains native importer restrictions and requires a target inside the analyzed graph", () => {
    const owner = resolveSourceSpecifier({ specifier: "@xsaas/saas-admin/features/_components/teams/team-sections.tsx", context: application });
    assert.ok(owner);
    const source = "@xsaas/app/generated/browser/client.ts";
    const teamPreview = resolveStorybookEffect({ source, importer: owner });
    assert.ok(teamPreview);
    const resolveRuntime = createStorybookModuleResolver({ moduleFiles: [teamPreview, tagPreview], resolveSource });
    expect(resolveRuntime({ specifier: source, containingFile: owner })).toBe(teamPreview);
    expect(resolveRuntime({ specifier: source, containingFile: collector })).toBeUndefined();
    expect(resolveRuntime({ specifier: "@xsaas/saas-vinext/utils/auth.ts", containingFile: owner })).toBeUndefined();
    expect(resolveRuntime({ specifier: "./google-tag", containingFile: collector })).toBe(tagPreview);
    expect(resolveRuntime({ specifier: "./collector-runtime", containingFile: collector })).toBeUndefined();
    expect(resolveRuntime({ specifier: "@xsaas/saas-server/composition/identity/other", containingFile: owner })).toBeUndefined();
    const outsideGraph = createStorybookModuleResolver({ moduleFiles: [], resolveSource });
    expect(outsideGraph({ specifier: source, containingFile: owner })).toBeUndefined();
    const noProjection = createStorybookModuleResolver({ moduleFiles: [teamPreview, tagPreview], resolveSource: () => undefined });
    expect(noProjection({ specifier: source, containingFile: owner })).toBeUndefined();
    expect(noProjection({ specifier: "./google-tag", containingFile: collector })).toBeUndefined();
  });

  it("a neutral native compiler cannot borrow the selected host projection or preview credit", () => {
    const configPath = path.join(directory, "tsconfig.json");
    const original = readFileSync(configPath, "utf8");
    const config = JSON.parse(original);
    config.compilerOptions.paths = {};
    try {
      writeFileSync(configPath, JSON.stringify(config));
      const result = spawnSync(path.join(REPOSITORY, "node_modules/.bin/oxlint"), [
        "--config", path.join(directory, "oxlint.json"), "--disable-nested-config", "--no-ignore", "--threads=1", "--format=json", ...selectedFiles,
      ], { cwd: REPOSITORY, encoding: "utf8", timeout: CLI_TIMEOUT_MS, env: repositoryEnvironment({ root: REPOSITORY }) });
      assert.ifError(result.error);
      assert.equal(result.status, 1, result.stdout + result.stderr);
      const neutral: LintOutput = JSON.parse(result.stdout);
      const actions = targets.find(({ source }) => source === "@xsaas/app/generated/browser/workspaces.ts");
      assert.ok(actions);
      const unused = neutral.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === actions.filename);
      expect(unused.map((diagnostic) => /Export "([^"]+)"/.exec(diagnostic.message)?.[1])).toContain("getTeamApiKeysAction");
      const transport = neutral.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === tagPreview);
      expect(transport.map((diagnostic) => /Export "([^"]+)"/.exec(diagnostic.message)?.[1])).toContain("createBrowserTag");
      expect(neutral.diagnostics.every((diagnostic) => diagnostic.code === "project(no-unused-module-exports)")).toBe(true);
    } finally {
      writeFileSync(configPath, original);
    }
  }, CLI_TIMEOUT_MS);

  function unusedNames(filename: string) {
    return output.diagnostics.filter((diagnostic) => path.resolve(REPOSITORY, diagnostic.filename) === filename)
      .map((diagnostic) => /Export "([^"]+)"/.exec(diagnostic.message)?.[1]).toSorted();
  }
});

interface LintOutput {
  diagnostics: { filename: string; code: string; message: string }[];
}

interface AnalysisTiming {
  files: number;
  phases: Record<string, number>;
  timing: { enabled: boolean; totals: { requestCount: number } };
}
