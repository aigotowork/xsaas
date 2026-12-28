import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";
import { parse } from "jsonc-parser";

const COMMAND_TIMEOUT_MS = 5_000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const binary = process.argv[2];
assert.ok(binary && isAbsolute(binary), "Pass an absolute installed Fallow 3.39.0 binary.");
const errors = [];
const config = parse(readFileSync(new URL("../../.fallowrc.jsonc", import.meta.url), "utf8"), errors);
assert.deepEqual(errors, []);
const root = mkdtempSync(join(tmpdir(), "fallow-policy-"));
const descriptor = "apps/starter/generated/i18n/messages.ts";
const action = "apps/starter/generated/actions/billing.ts";
const browserActions = "apps/starter/generated/browser/workspaces.ts";
const actionPreview = "tools/storybook/mocks/actions.ts";
const workspaceActions = ["acceptInvitationAction", "getPendingInvitationsForCurrentUserAction", "getTeamApiKeysAction", "updateSelectedTeamAction"];
const aliasNamespaces = [
  { path: "tools/storybook/mocks/auth-client.ts", names: ["authClient"] },
  { path: "tools/storybook/mocks/i18n-server.ts", names: ["getLocale", "getMessages", "translateMessage"] },
  { path: "tools/storybook/mocks/stats.ts", names: ["getGithubStars"] },
  { path: "tools/storybook/mocks/studio-bff.ts", names: ["createStudioBFFClient"] },
  { path: "tools/storybook/mocks/turnstile.tsx", names: ["Turnstile"] },
];
const effect = "tools/storybook/mocks/google-tag.ts";
const facade = "packages/saas-server/src/modules/cms/index.ts";
const privateModule = "packages/saas-server/src/modules/cms/private-control.ts";
const extension = "packages/saas-admin/src/features/cms/_components/editor/image-upload-node/image-upload-node-extension.ts";

try {
  put({ path: "package.json", source: JSON.stringify({ private: true, type: "module", scripts: { start: "node app.mjs" } }) });
  put({ path: "app.mjs", source: "import { collision as a } from './src/a.ts'; import { collision as b } from './src/b.ts'; import * as ambiguous from './src/ambiguous.ts'; import * as aliases from './src/aliases.ts'; import { adjustBillingCreditsAction } from './apps/starter/generated/actions/billing.ts'; import { Glyph } from './packages/ui/src/assets/families/editor/content.ts'; import { browserEffect } from './src/effect.ts'; import { getMessages as s } from './packages/saas-vinext/src/i18n/server.ts'; import { getMessages as t } from './packages/i18n/src/translator.ts'; console.log(a,b,ambiguous,aliases,adjustBillingCreditsAction,Glyph,browserEffect,s,t);\n" });
  put({ path: "preview-host.mjs", source: `import { adjustBillingCreditsAction } from './preview.ts'; import { browserEffect } from './${effect}'; import { browserEffect as runtimeEffect } from './src/effect.ts'; import { ${workspaceActions.join(", ")} } from './${browserActions}'; import { ${workspaceActions.map((name) => `${name} as preview${name}`).join(", ")} } from './${actionPreview}'; console.log(adjustBillingCreditsAction,browserEffect,runtimeEffect,${workspaceActions.join(",")},${workspaceActions.map((name) => `preview${name}`).join(",")});\n` + aliasNamespaces.map(({ path }, index) => `import { reset${index} } from './${path}'; reset${index}();`).join("\n") });
  put({ path: "src/ambiguous.ts", source: "export * from './a'; export * from './b';\n" });
  put({ path: "src/aliases.ts", source: "export { collision as first } from './a'; export { collision as second } from './b';\n" });
  put({ path: "src/a.ts", source: "export const collision = 1;\n" });
  put({ path: "native-fixture.mjs", source: "import './v8-natives.js'; import './genuine-missing-control.js';\n" });
  put({ path: "native-fixture-host.mjs", source: "import './native-fixture.mjs';\n" });
  put({ path: "src/b.ts", source: "export const collision = 2;\n" });
  put({ path: "src/unused-control.ts", source: "export const neverUsed = 1;\n" });
  put({ path: action, source: "'use server'; const actions = { invoke: (...args: unknown[]) => args }; export async function adjustBillingCreditsAction(...args: Parameters<typeof actions.invoke>) { return actions.invoke(...args); }\n" });
  put({ path: "preview.ts", source: "import { fn } from 'storybook/test'; import type * as NativeActions from './apps/starter/generated/actions/billing'; export const adjustBillingCreditsAction = fn<typeof NativeActions.adjustBillingCreditsAction>().mockImplementation(async () => { throw new Error('unconfigured'); });\n" });
  put({ path: browserActions, source: workspaceActions.map((name) => `export async function ${name}() { return { data: null }; }`).join("\n") });
  put({ path: actionPreview, source: "import { fn } from 'storybook/test';\n" + `import type * as NativeActions from '../../../${browserActions}';\n` + workspaceActions.map((name) => `export const ${name} = fn<typeof NativeActions.${name}>().mockImplementation(async () => { throw new Error('unconfigured'); });`).join("\n") });
  for (const [index, { path, names }] of aliasNamespaces.entries()) {
    put({ path, source: `export function reset${index}() {}\n` + names.map((name) => `export function ${name}() { return null; }`).join("\n") });
  }
  put({ path: effect, source: "export function browserEffect() { return 2; }\n" });
  put({ path: "src/effect.ts", source: "export function browserEffect() { return 1; }\n" });
  put({ path: descriptor, source: "export interface PublicMessages { value: string; } export const publicMessages = { namespace: 'Public' };\n" });
  put({ path: "namespace-host.mjs", source: [
    "import { createCapability } from './packages/saas-server/src/modules/cms/index.ts';",
    "import { privateControl } from './packages/saas-server/src/modules/cms/private-control.ts';",
    "import { contentContract as browser } from './packages/saas-server/src/contracts/browser/content.ts';",
    "import { contentContract as publicApi } from './packages/saas-server/src/contracts/public/content.ts';",
    "import { canToggle as code, shouldShowButton as codeVisible } from './packages/ui/src/editor/controls/structure/code-block-button/use-code-block.ts';",
    "import { canToggle as heading, shouldShowButton as headingVisible } from './packages/ui/src/editor/controls/structure/heading-button/use-heading.ts';",
    `import { ImageUploadNode as extension } from './${extension}';`,
    "import { ImageUploadNode as renderer } from './src/node-view.ts';",
    "import { databaseQueries as notifications } from './packages/saas-server/src/modules/notifications/repository/inspection.ts';",
    "import { databaseQueries as scheduler } from './packages/saas-server/src/modules/scheduler/repository/inspection.ts';",
    "import { databaseQueryInputs as inputs } from './packages/saas-server/src/modules/diagnostics/schemas/database-scenario.schema.ts';",
    "import { databaseQueryInputs as schedulerInput } from './packages/saas-server/src/modules/diagnostics/schemas/query-inputs/scheduler.ts';",
    "console.log(createCapability,privateControl,browser,publicApi,code,codeVisible,heading,headingVisible,extension,renderer,notifications,scheduler,inputs,schedulerInput);",
  ].join("\n") });
  put({ path: facade, source: "export type { PublicCapability } from './contracts'; export { createCapability } from './service';\n" });
  put({ path: "packages/saas-server/src/modules/cms/contracts.ts", source: "export interface PublicCapability { read(): string; }\n" });
  put({ path: "packages/saas-server/src/modules/cms/service.ts", source: "export function createCapability() { return { read: () => 'value' }; }\n" });
  put({ path: privateModule, source: "export function privateControl() { return 1; } export interface PrivateUnused { value: string; }\n" });
  put({ path: "packages/saas-server/src/contracts/browser/content.ts", source: "export const contentContract = { searchDocs: 'relative-results' };\n" });
  put({ path: "packages/saas-server/src/contracts/public/content.ts", source: "export const contentContract = { searchPublicDocs: 'absolute-results' };\n" });
  for (const control of ["code-block", "heading"]) {
    put({ path: `packages/ui/src/editor/controls/structure/${control}-button/use-${control}.ts`, source: `export function canToggle() { return '${control}'; } export function shouldShowButton() { return '${control}'; }\n` });
  }
  put({ path: extension, source: "export const ImageUploadNode = { name: 'tiptap-extension' };\n" });
  put({ path: "src/node-view.ts", source: "export function ImageUploadNode() { return 'react-node-view'; }\n" });
  for (const domain of ["notifications", "scheduler"]) {
    put({ path: `packages/saas-server/src/modules/${domain}/repository/inspection.ts`, source: `export const databaseQueries = [{ id: '${domain}' }];\n` });
    put({ path: `packages/saas-server/src/modules/diagnostics/schemas/query-inputs/${domain}.ts`, source: `export const databaseQueryInputs = [{ id: '${domain}' }];\n` });
  }
  put({ path: "packages/saas-server/src/modules/diagnostics/schemas/database-scenario.schema.ts", source: "const modules = import.meta.glob('./query-inputs/*.ts', { eager: true, import: 'databaseQueryInputs' }); export const databaseQueryInputs = Object.values(modules).flat();\n" });
  put({ path: "scripts/checks/run.mjs", source: "console.log('supervisor');\n" });
  put({ path: "packages/tooling/src/codegen/generate-server-actions.mjs", source: "console.log('generator');\n" });
  put({ path: "packages/ui/src/assets/inventory.ts", source: "export const inventory = [];\n" });
  const assets = config.framework.find((plugin) => plugin.name === "semantic-asset-namespaces");
  assert.equal(assets.entryPointRole, "runtime");
  for (const [index, path] of assets.entryPoints.entries()) {
    put({ path, source: `export const asset${index} = ${index};\n` });
  }
  put({ path: "packages/ui/src/assets/families/editor/content.ts", source: "import { Glyph as component } from '../../glyph'; export const Glyph = { component };\n" });
  put({ path: "packages/ui/src/assets/glyph.ts", source: "export function Glyph() { return 'svg'; }\n" });
  for (const path of config.framework.find((plugin) => plugin.name === "i18n-runtime-namespaces").entryPoints) {
    put({ path, source: path.endsWith("server.ts") ? "export const getMessages = 1;\n" : path.endsWith("translator.ts") ? "export const getMessages = 2;\n" : "export const namespaceEntry = 1;\n" });
  }
  assert.equal(typeof config.resolve?.inputProvider, "string");
  const unscopedProvider = probe({ name: "provider-without-program-scope", framework: [], ignoreUnresolvedImports: [], resolve: { inputProvider: config.resolve.inputProvider }, expectedStatus: 2 });
  assert.equal(unscopedProvider.error, true);
  assert.equal(unscopedProvider.exit_code, 2);
  assert.equal(unscopedProvider.code, "FALLOW_PROGRAM_INPUTS_FAILED");
  assert.equal(unscopedProvider.context, "analysis.programs");
  assert.match(unscopedProvider.message, /inputProvider requires an explicit selected and declared program scope/u);
  assert.ok(!Object.hasOwn(unscopedProvider, "verdict"));
  const baseline = probe({ name: "ordinary-imported-namespaces", framework: [], ignoreUnresolvedImports: [] });
  const before = baseline.duplicate_exports.map((finding) => finding.export_name);
  assert.deepEqual(before, ["collision"], "Only the actual ambiguous ESM re-export surface is a duplicate.");
  for (const name of ["adjustBillingCreditsAction", ...workspaceActions, "Glyph", "browserEffect", "getMessages", "contentContract", "canToggle", "shouldShowButton", "ImageUploadNode", "databaseQueries", "databaseQueryInputs"]) {
    assert.ok(!before.includes(name), `Independent namespaces are legal without an ignore: ${name}.`);
  }
  assert.ok(baseline.unused_files.some((finding) => finding.path === descriptor));
  assert.ok(baseline.unused_types.some((finding) => finding.path === facade && finding.export_name === "PublicCapability"));
  assert.ok(baseline.unresolved_imports.some((finding) => finding.specifier === "./v8-natives.js"));
  for (const { path, names } of aliasNamespaces) {
    for (const name of names) {
      assert.ok(baseline.unused_exports.some((finding) => finding.path === path && finding.export_name === name), `Baseline must reproduce alias-only ${path}#${name}`);
    }
  }
  const registered = probe({ name: "declared-public-and-host-entry-namespaces", framework: config.framework });
  assert.ok(!registered.unresolved_imports.some((finding) => finding.specifier === "./v8-natives.js"));
  assert.ok(registered.unresolved_imports.some((finding) => finding.specifier === "./genuine-missing-control.js"));
  const after = registered.duplicate_exports.map((finding) => finding.export_name);
  assert.deepEqual(after, ["collision"]);
  assert.ok(registered.unused_files.some((finding) => finding.path === "src/unused-control.ts"));
  assert.ok(!registered.unused_files.some((finding) => finding.path === descriptor));
  assert.ok(!registered.unused_exports.some((finding) => finding.path === descriptor));
  assert.ok(!registered.unused_types.some((finding) => finding.path === descriptor));
  assert.ok(!registered.unused_types.some((finding) => finding.path === facade));
  assert.ok(registered.unused_types.some((finding) => finding.path === privateModule && finding.export_name === "PrivateUnused"));
  for (const { path, names } of aliasNamespaces) {
    assert.ok(!registered.unused_exports.some((finding) => finding.path === path && names.includes(finding.export_name)));
  }
  assert.equal(registered.duplicate_exports[0].effective_severity, "error");
  process.stdout.write("Native namespace policy controls passed; genuine collision/unused controls remain findings.\n");
} finally {
  rmSync(root, { recursive: true, force: true });
  process.stdout.write(`Removed isolated fixture ${root}\n`);
}

function probe({ name, framework, ignoreUnresolvedImports = config.ignoreUnresolvedImports, resolve = {}, expectedStatus = 1 }) {
  // Policy-only scenarios select their own unscoped resolver inputs.
  put({ path: ".fallowrc.jsonc", source: JSON.stringify({ ...config, resolve, framework, ignoreUnresolvedImports, entry: ["preview-host.mjs", "namespace-host.mjs", "native-fixture-host.mjs"] }) });
  const args = ["dead-code", "--root", root, "--config", join(root, ".fallowrc.jsonc"), "--format", "json", "--no-cache", "--threads", "1", "--no-type-aware", "--no-production"];
  const started = Date.now();
  const result = spawnSync(binary, args, {
    cwd: root, encoding: "utf8", timeout: COMMAND_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES,
    env: { ...process.env, RAYON_NUM_THREADS: "1", FALLOW_TYPE_AWARE: "false", FALLOW_TELEMETRY_DISABLED: "1" },
  });
  process.stdout.write(`${JSON.stringify({ name, command: binary, args, status: result.status, signal: result.signal, error: result.error?.message, durationMs: Date.now() - started, stdout: result.stdout, stderr: result.stderr })}\n`);
  assert.ifError(result.error);
  assert.equal(result.status, expectedStatus, expectedStatus === 1 ? "Both cases must retain genuine gating controls." : "An input provider without program scope must remain a native refusal.");
  const report = JSON.parse(result.stdout);
  if (expectedStatus === 1) {
    assert.equal(report.version, "3.39.0");
  }
  return report;
}

function put({ path, source }) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, source);
}
