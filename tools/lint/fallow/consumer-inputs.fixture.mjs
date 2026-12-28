import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SOURCE = fileURLToPath(new URL("../../../", import.meta.url));
const TIMEOUT_MS = 120_000;
const MAX_BYTES = 16 * 1024 * 1024;
const [binary, matrixBinary] = process.argv.slice(2);
assert.ok(path.isAbsolute(binary) && path.isAbsolute(matrixBinary));
const root = mkdtempSync(path.join(tmpdir(), "fallow-consumer-inputs-"));
const programs = ["apps/a/tsconfig.json", "apps/b/tsconfig.json"];
let contexts;
const provider = "tools/lint/fallow/consumer-inputs.mjs";
const wizard = "packages/tooling/src/setup/ui";
const checkout = "packages/tooling/src/promotion/stripe-sandbox/checkout-recovery/integration";
// Match the repository's maintained-source boundary: native defaults ignore build/.
const policy = { entry: ["apps/*/main.ts"], ignorePatterns: ["!packages/tooling/src/build/**"], includeEntryExports: true, showCascade: true, audit: { health: false, dupes: false } };

try {
  prepareSnapshot();
  // Base has its own policy without an input provider. Head may not lend it one.
  put({ file: ".fallowrc.json", source: JSON.stringify(policy) });
  git(["init", "-b", "main"]);
  git(["add", "."]);
  git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "snapshot without provider"]);
  const current = { ...policy, resolve: { inputProvider: provider } };
  put({ file: ".fallowrc.json", source: JSON.stringify(current) });
  const a = selected({ app: "a" });
  for (const file of ["cases/a.test.ts", "setup/actual.mjs", "tools/runtime.mjs", "apps/a/clients/cli/src/index.ts", "apps/a/clients/cli/src/helper.ts"]) {
    assert.ok(!unusedFile({ report: a, file }), file);
  }
  for (const file of ["cases/excluded.test.ts", "cases/base-only.test.ts", "cases/b.test.ts", "cases/uninvoked.test.ts", "vitest.uninvoked.config.mjs", "apps/a/clients/cli/src/dead.ts", "apps/a/clients/admin-cli/src/index.ts"]) {
    assert.ok(unusedFile({ report: a, file }), file);
  }
  assert.ok(!unusedExport({ report: a, file: "tools/runtime.mjs", name: "used" }));
  assert.ok(unusedExport({ report: a, file: "tools/runtime.mjs", name: "idle" }), "A declaration-only import cannot credit the runtime binding.");
  assert.ok(!unusedExport({ report: a, file: "tools/build-cache.ts", name: "CACHE_CONFIG" }));
  assert.ok(unusedExport({ report: a, file: "tools/build-cache.ts", name: "privateCache" }));
  for (const file of ["packages/tests/a.test.mjs", "packages/tests/b.test.mjs"]) {
    assert.ok(!unusedFile({ report: a, file }), file);
  }
  assert.ok(unusedFile({ report: a, file: "packages/tests/private.mjs" }));
  assert.ok(!unusedExport({ report: a, file: "tools/node-runtime.mjs", name: "used" }));
  assert.ok(unusedExport({ report: a, file: "tools/node-runtime.mjs", name: "idle" }));
  assert.ok(!(a.workspace_diagnostics ?? []).some(({ kind, path: file }) => kind === "excluded-by-default-ignore" && file === "packages/tooling/src/build"), "The negative export subject must be inside the real maintained-source graph.");
  assert.ok(!unusedFile({ report: a, file: "packages/tooling/src/build/promise-context.worker.mjs" }));
  assert.ok(unusedExport({ report: a, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "namedWorker" }), "The loader is A's only route to the Worker and credits only default.");
  assert.ok(!unusedExport({ report: a, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "default" }));
  assert.ok(unusedExport({ report: a, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "privateWorker" }));
  assert.ok(!unusedExport({ report: a, file: "packages/tooling/src/operations/release-runtime.mjs", name: "runReleaseCandidate" }));
  assert.ok(unusedExport({ report: a, file: "packages/tooling/src/operations/release-runtime.mjs", name: "privateRuntime" }));
  for (const file of [`${wizard}/frontend/main.tsx`, "cases/checkout-bootstrap.case.ts", "cases/checkout-journey.case.ts"]) {
    assert.ok(!unusedFile({ report: a, file }), file);
  }
  for (const file of [`${wizard}/frontend/private.ts`, `${checkout}/dormant.config.ts`, "cases/checkout-dormant.case.ts"]) {
    assert.ok(unusedFile({ report: a, file }), file);
  }
  assert.ok(!unusedExport({ report: a, file: "apps/a/clients/sdk/src/index.ts", name: "publicPort" }));
  assert.ok(!existsSync(path.join(root, "setup-ran")), "Setup is input, never invoked by analysis.");
  assert.ok(!existsSync(path.join(root, "apps/a/.cache/api-clients")), "The actual builder is not executed to discover inputs.");
  const b = selected({ app: "b" });
  assert.ok(!unusedFile({ report: b, file: "cases/b.test.ts" }));
  assert.ok(unusedFile({ report: b, file: "cases/a.test.ts" }));
  assert.ok(unusedFile({ report: b, file: "vitest.uninvoked.config.mjs" }));
  assert.ok(unusedFile({ report: b, file: "tools/build-cache.ts" }), "Another app's build does not create a local invocation.");
  assert.ok(!unusedFile({ report: b, file: "packages/tests/a.test.mjs" }));
  assert.ok(unusedFile({ report: b, file: "packages/tests/private.mjs" }));
  assert.ok(unusedFile({ report: b, file: "packages/tooling/src/build/promise-context-runtime.mjs" }), "Compiler membership and a declared test-loader do not make the producer live.");
  assert.ok(!unusedFile({ report: b, file: "packages/tooling/src/build/promise-context.worker.mjs" }), "B's main independently reaches the target module.");
  assert.ok(!unusedExport({ report: b, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "namedWorker" }));
  assert.ok(unusedExport({ report: b, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "privateWorker" }));
  assert.ok(unusedExport({ report: b, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "default" }), "Independent named-import reachability cannot activate another test's default loader credit.");
  assert.ok(!unusedExport({ report: b, file: "packages/tooling/src/operations/release-runtime.mjs", name: "runReleaseCandidate" }), "The declared open workflow input can successfully select either native application.");
  for (const file of [`${wizard}/frontend/main.tsx`, "cases/checkout-bootstrap.case.ts", "cases/checkout-journey.case.ts"]) {
    assert.ok(unusedFile({ report: b, file }), file);
  }
  const request = path.join(root, "matrix-request.json");
  writeFileSync(request, JSON.stringify({ root, config: path.join(root, ".fallowrc.json"), base: "main", typeAware: false, layout: { headPrograms: programs, basePrograms: programs } }));
  const matrix = execute({ command: matrixBinary, args: [request] });
  assert.ok([0, 1].includes(matrix.status), matrix.stdout + matrix.stderr);
  const matrixReport = JSON.parse(matrix.stdout);
  const runs = matrixReport.program_runs;
  assert.equal(runs.length, 4);
  assert.ok(unusedFile({ report: matrixReport.dead_code, file: "vitest.uninvoked.config.mjs" }), "A discovered config remains unused after repository coverage and consumption reconciliation.");
  for (const run of runs.filter(({ snapshot }) => snapshot === "head")) {
    assert.ok(unusedFile({ report: run.native_raw, file: "vitest.uninvoked.config.mjs" }));
    assert.ok(run.native_inputs.loads.every(({ producer }) => producer !== "vitest.uninvoked.config.mjs"));
  }
  assert.ok(runs.filter(({ snapshot }) => snapshot === "base").every(({ native_inputs: inputs }) => inputs === null));
  const actual = runs.find(({ snapshot, program }) => snapshot === "head" && program === programs[0]).native_inputs;
  assert.equal(actual.root, root);
  assert.equal(actual.program, programs[0]);
  assert.ok(!Object.hasOwn(actual, "projection_sources"), "Default inputs must remain consumable by the persisted strict protocol.");
  assert.ok(actual.loads.some(({ producer, include }) => producer === "vitest.actual.config.mjs" && include.includes("cases/a.test.ts")));
  assert.ok(actual.loads.every(({ producer }) => producer !== "vitest.uninvoked.config.mjs"));
  const nodeLoads = actual.loads.filter(({ producer }) => producer.startsWith("packages/tests/"));
  assert.deepEqual(nodeLoads.map(({ producer, include }) => ({ producer, include })), [
    { producer: "packages/tests/a.test.mjs", include: ["packages/tests/a.test.mjs"] },
    { producer: "packages/tests/b.test.mjs", include: ["packages/tests/b.test.mjs"] },
  ]);
  assert.ok(!Object.hasOwn(actual.dependencies, "packages/tests/private.mjs"));
  assert.ok(actual.loads.some(({ producer, include }) => producer === `${wizard}/assets.ts` && include.includes(`${wizard}/frontend/main.tsx`)));
  assert.ok(actual.loads.some(({ producer, include, files }) => producer === `${checkout}/bootstrap.config.ts` && include.includes("cases/checkout-bootstrap.case.ts") && files.includes("setup/actual.mjs")));
  assert.ok(actual.loads.some(({ producer, include, files }) => producer === `${checkout}/journey.config.ts` && include.includes("cases/checkout-journey.case.ts") && files.length === 0));
  assert.ok(actual.loads.every(({ producer }) => producer !== `${checkout}/dormant.config.ts`));
  assert.ok(actual.loads.some(({ producer, include, exports }) => producer === "apps/a/host/vite.config.ts"
    && include.includes("apps/a/host/vite.config.ts") && exports[producer].includes("default")));
  assert.ok(actual.loads.some(({ tool, producer, exports }) => tool === "test-loader" && producer === "packages/tooling/src/build/promise-context-runtime.mjs" && exports["packages/tooling/src/build/promise-context.worker.mjs"]?.join() === "default"));
  assert.ok(actual.loads.some(({ producer, command }) => producer === "packages/tooling/src/operations/release-command.mjs" && command.endsWith("runtime --ready")));
  assert.ok(!unusedExport({ report: matrixReport.dead_code, file: "tools/build-cache.ts", name: "CACHE_CONFIG" }));
  assert.ok(unusedExport({ report: matrixReport.dead_code, file: "tools/build-cache.ts", name: "privateCache" }));
  for (const file of [provider, ".github/workflows/ci.yml", "config/inputs.mjs", "packages/tooling/src/codegen/api-client-build-plan.mjs", "packages/tooling/src/build/promise-context-inputs.mjs", "packages/tooling/src/build/promise-context-runtime.mjs", "packages/tooling/src/build/promise-context.worker.mjs", "packages/tooling/src/operations/release-output-plan.mjs", "packages/tooling/src/operations/release-command.mjs", "tools/lint/fallow/workflow-values.mjs", "pnpm-lock.yaml", "packages/tests/a.test.mjs", "packages/tests/b.test.mjs", "tools/lint/fallow/vinext-inputs.mjs", "apps/a/host/vite.config.ts", `${wizard}/build-inputs.mjs`, `${wizard}/frontend/index.html`, `${wizard}/frontend/main.tsx`, `${checkout}/phase-plan.mjs`]) {
    assert.match(actual.dependencies[file], /^[0-9a-f]{64}$/u);
  }
  // Removing the real call removes liveness; configuration existence grants none.
  const workflow = readFileSync(path.join(root, ".github/workflows/ci.yml"), "utf8");
  const manifest = readFileSync(path.join(root, "package.json"), "utf8");
  put({ file: "package.json", source: JSON.stringify({ ...JSON.parse(manifest), scripts: {} }) });
  put({ file: ".github/workflows/ci.yml", source: "jobs: {}\n" });
  // Keep the target live under an independent named import even with no selected tests.
  const aMain = readFileSync(path.join(root, "apps/a/main.ts"), "utf8");
  put({ file: "apps/a/main.ts", source: readFileSync(path.join(root, "apps/b/main.ts"), "utf8") });
  const empty = selected({ app: "a" });
  put({ file: "apps/a/main.ts", source: aMain });
  assert.ok(unusedFile({ report: empty, file: "cases/a.test.ts" }));
  assert.ok(unusedFile({ report: empty, file: "packages/tests/a.test.mjs" }));
  assert.ok(unusedExport({ report: empty, file: "tools/node-runtime.mjs", name: "used" }));
  assert.ok(unusedFile({ report: empty, file: "tools/build-cache.ts" }), "A dormant native config does not execute its imports.");
  assert.ok(unusedExport({ report: empty, file: "packages/tooling/src/build/promise-context.worker.mjs", name: "default" }), "A reachable Worker does not inherit credit from an uninvoked test loader.");
  assert.ok(unusedExport({ report: empty, file: "packages/tooling/src/operations/release-runtime.mjs", name: "runReleaseCandidate" }));
  for (const file of [`${wizard}/frontend/main.tsx`, "cases/checkout-bootstrap.case.ts", "cases/checkout-journey.case.ts", `${checkout}/bootstrap.config.ts`, `${checkout}/journey.config.ts`]) {
    assert.ok(unusedFile({ report: empty, file }), file);
  }
  put({ file: "package.json", source: manifest });
  put({ file: ".github/workflows/ci.yml", source: workflow.replace("vitest.actual.config.mjs", "$UNKNOWN_CONFIG") });
  const unknown = selected({ app: "a", error: true });
  assert.equal(unknown.code, "FALLOW_PROGRAM_INPUTS_FAILED");
  assert.match(unknown.message, /config is not explicit/u);
  assert.ok(!Object.hasOwn(unknown, "verdict"));
  put({ file: ".github/workflows/ci.yml", source: workflow });
  const unsupportedProvider = "tools/lint/fallow/unsupported-inputs.mjs";
  for (const [expression, reason] of [
    ["{ ...result, projection_sources: [] }", /projection_sources/u],
    ["{ ...result, version: 1 }", /test-loader requires.*v2/u],
    ["{ ...result, loads: result.loads.map(load => load.tool === 'test-loader' ? { ...load, tool: 'unknown-loader' } : load) }", /unsupported loader/u],
    ["{ ...result, loads: result.loads.map(load => load.tool === 'test-loader' ? { ...load, include: ['**/*.mjs'] } : load) }", /one literal target/u],
  ]) {
    put({ file: unsupportedProvider, source: `import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const child = spawnSync(process.execPath, [fileURLToPath(new URL('./consumer-inputs.mjs', import.meta.url)), ...process.argv.slice(2)], {
  input: readFileSync(0), encoding: 'utf8', timeout: 115_000, maxBuffer: 8 * 1024 * 1024,
});
if (child.error || child.status !== 0) {
  throw new Error(child.error?.message ?? child.stderr);
}
const result = JSON.parse(child.stdout);
result.dependencies[${JSON.stringify(unsupportedProvider)}] = createHash('sha256').update(readFileSync(new URL(import.meta.url))).digest('hex');
process.stdout.write(JSON.stringify(${expression}));` });
    const unsupported = selected({ app: "a", error: true, inputProvider: unsupportedProvider });
    assert.equal(unsupported.code, "FALLOW_PROGRAM_INPUTS_FAILED");
    assert.match(unsupported.message, reason);
    assert.ok(!Object.hasOwn(unsupported, "verdict"), "Unsupported inputs cannot silently grant analysis capability.");
  }
  rmSync(path.join(root, unsupportedProvider));
  engineeringRoleControls();
  rmSync(path.join(root, "node_modules"));
  const unavailable = selected({ app: "a", error: true });
  assert.equal(unavailable.code, "FALLOW_PROGRAM_INPUTS_FAILED");
  assert.match(unavailable.message, /Cannot find|ERR_MODULE_NOT_FOUND/u);
  process.stdout.write("Snapshot provider, actual native consumers, overrides, runtime identity and honest missing-loader controls passed.\n");
} finally {
  rmSync(root, { recursive: true, force: true });
}

function prepareSnapshot() {
  for (const file of [provider, "tools/lint/fallow/consumer-commands.mjs", "tools/lint/fallow/workflow-values.mjs", "tools/lint/fallow/consumer-invocations.mjs", "tools/lint/fallow/vinext-inputs.mjs", "pnpm-lock.yaml", ...["run", "launcher", "context", "register", "command-plan"].map((name) => `packages/tooling/src/application/${name}.mjs`), "packages/tooling/src/operations/release-output-plan.mjs", "packages/tooling/src/build/promise-context-inputs.mjs", "packages/tooling/src/codegen/api-client-build-plan.mjs", "packages/tooling/src/codegen/build-api-clients.mjs", "packages/tooling/src/promotion/stripe-sandbox/child-inputs.mjs", `${checkout}/phase-plan.mjs`, `${wizard}/build-inputs.mjs`]) {
    const destination = path.join(root, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    copyFileSync(path.join(SOURCE, file), destination);
  }
  symlinkSync(path.join(SOURCE, "node_modules"), path.join(root, "node_modules"), "dir");
  put({ file: ".gitignore", source: "node_modules\n" });
  put({ file: "package.json", source: JSON.stringify({ private: true, type: "module", devDependencies: { vitest: "4.1.11" }, scripts: {
    wizard: "node packages/tooling/src/application/command.mjs --app a setup:ui",
    checkout: "node packages/tooling/src/application/command.mjs --app a stripe:checkout-recovery",
    bootstrap: "node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:bootstrap",
    journey: "node packages/tooling/src/application/command.mjs --app a test:checkout-recovery:journey",
    bundle: "node packages/tooling/src/application/command.mjs --app a bundle",
  } }) });
  for (const file of ["packages/tooling/src/application/command.mjs", `${wizard}/index.ts`, `${wizard}/assets.ts`, `${wizard}/frontend/main.tsx`, `${checkout}/run.ts`, `${checkout}/phase.ts`]) {
    put({ file, source: "throw new Error('planning must never execute a server, build or operation');" });
  }
  put({ file: `${wizard}/frontend/private.ts`, source: "export const privateWizard = 1;" });
  put({ file: `${wizard}/frontend/index.html`, source: '<script type="module" src="/main.tsx"></script>' });
  put({ file: "packages/tooling/src/promotion/stripe-sandbox/catalog-fixture.mjs", source: "throw new Error('no provider or catalog operation during analysis');" });
  for (const phase of ["bootstrap", "journey"]) {
    put({ file: `${checkout}/${phase}.config.ts`, source: `export default { test: { include: ['cases/checkout-${phase}.case.ts'], globalSetup: ${phase === "bootstrap" ? "['setup/actual.mjs']" : "[]"} } };` });
    put({ file: `cases/checkout-${phase}.case.ts`, source: "throw new Error('case must not execute');" });
  }
  put({ file: `${checkout}/dormant.config.ts`, source: "throw new Error('uninvoked config must never load');" });
  put({ file: "cases/checkout-dormant.case.ts", source: "throw new Error('uninvoked case');" });
  put({ file: "tsconfig.json", source: JSON.stringify({ files: [], references: programs.map((path) => ({ path })) }) });
  for (const app of ["a", "b"]) {
    put({ file: `apps/${app}/package.json`, source: JSON.stringify({ private: true, xsaas: { id: app } }) });
    put({ file: `apps/${app}/tsconfig.json`, source: JSON.stringify({ compilerOptions: { allowJs: true, noEmit: true, module: "esnext", moduleResolution: "bundler", target: "esnext", skipLibCheck: true }, include: ["./**/*.ts", "../../cases/**/*", "../../tools/**/*", "../../packages/**/*", "../../config/**/*", "../../setup/**/*", "../../*.mjs"] }) });
    put({ file: `apps/${app}/main.ts`, source: app === "a" ? "console.log('a');" : "import { namedWorker } from '../../packages/tooling/src/build/promise-context.worker.mjs'; console.log(namedWorker);" });
    for (const surface of ["sdk", "cli", "admin-sdk", "admin-cli"]) {
      put({ file: `apps/${app}/clients/${surface}/package.json`, source: JSON.stringify({ private: true, name: `fixture-${app}-${surface}` }) });
      put({ file: `apps/${app}/clients/${surface}/src/index.ts`, source: surface === "cli" ? "import { helper } from './helper'; console.log(helper);" : "export const publicPort = 1;" });
    }
    put({ file: `apps/${app}/clients/cli/src/helper.ts`, source: "export const helper = 1;" });
    put({ file: `apps/${app}/clients/cli/src/dead.ts`, source: "export const dead = 2;" });
  }
  for (const file of ["a", "b", "excluded", "base-only", "uninvoked"]) {
    put({ file: `cases/${file}.test.ts`, source: file === "a" ? "import { used } from '../tools/runtime.mjs'; import type { idle } from '../tools/runtime.mjs'; import { createWorker } from '../packages/tooling/src/build/promise-context-runtime.mjs'; console.log(used(), createWorker()); export type T = typeof idle;" : "console.log('case');" });
  }
  put({ file: "packages/tooling/src/build/promise-context-runtime.mjs", source: "export function createWorker() { throw new Error('provider must not execute Workers or bundles'); }" });
  put({ file: "packages/tooling/src/build/promise-context.worker.mjs", source: "export const namedWorker = 1; export const privateWorker = 2; export default { fetch() {} };" });
  put({ file: "packages/tooling/src/operations/release-command.mjs", source: "import { runReleaseCandidate } from './release-runtime.mjs'; runReleaseCandidate(); throw new Error('provider must not execute release commands');" });
  put({ file: "packages/tooling/src/operations/release-runtime.mjs", source: "export function runReleaseCandidate() {} export function privateRuntime() {}" });
  put({ file: "tools/runtime.mjs", source: "export function used() { return 1; } export function idle() { return 2; }" });
  put({ file: "apps/a/host/vite.config.ts", source: "import { CACHE_CONFIG } from '../../../tools/build-cache.ts'; export default { cache: CACHE_CONFIG }; throw new Error('must not run config/plugin hooks');" });
  put({ file: "tools/build-cache.ts", source: "export const CACHE_CONFIG = { ttl: 42 }; export const privateCache = 0;" });
  put({ file: "tools/runtime.d.mts", source: "export declare function used(): number; export declare function idle(): number;" });
  for (const file of ["a", "b"]) {
    put({ file: `packages/tests/${file}.test.mjs`, source: "import { used } from '../../tools/node-runtime.mjs'; used(); throw new Error('input discovery must never run tests');" });
  }
  put({ file: "packages/tests/private.mjs", source: "export const unused = 1;" });
  put({ file: "tools/node-runtime.mjs", source: "export function used() { return 1; } export function idle() { return 2; }" });
  put({ file: "setup/actual.mjs", source: "export default () => { throw new Error('setup must never run'); };" });
  put({ file: "config/inputs.mjs", source: "export function actual(app) { return { include: [`cases/${app}.test.ts`, 'cases/excluded.test.ts'], exclude: ['cases/excluded.test.ts'] }; }" });
  put({ file: "vitest.base.config.mjs", source: "export default { test: { include: ['cases/base-only.test.ts'] } };" });
  put({ file: "vitest.actual.config.mjs", source: "import base from './vitest.base.config.mjs'; import { actual } from './config/inputs.mjs'; export default async () => ({ ...base, test: { ...base.test, ...actual(process.env.XSAAS_APP), setupFiles: ['./setup/actual.mjs'] } });" });
  put({ file: "vitest.uninvoked.config.mjs", source: "throw new Error('uninvoked config must never be evaluated');" });
  put({ file: ".github/workflows/ci.yml", source: `on:
  workflow_dispatch:
    inputs:
      application: {type: string, default: a}
jobs:
  consumers:
    strategy:
      matrix: {app: [a, b]}
    steps:
      - run: node packages/tooling/src/application/run.mjs --app \${{ matrix.app }} -- vitest run --config vitest.actual.config.mjs
      - run: node packages/tooling/src/application/run.mjs --app \${{ matrix.app }} -- node packages/tooling/src/codegen/build-api-clients.mjs --surface public
      - run: node packages/tooling/src/application/run.mjs --app \${{ matrix.app }} -- echo vitest --config vitest.uninvoked.config.mjs
      - run: node packages/tooling/src/application/run.mjs --app \${{ matrix.app }} -- node --test --test-concurrency=1 'packages/tests/*.test.mjs'
  selected-release:
    env: {XSAAS_APP: "\${{ inputs.application || 'a' }}"}
    outputs: {app: "\${{ steps.selection.outputs.app }}"}
    steps:
      - id: selection
        run: node packages/tooling/src/application/run.mjs --app "$XSAAS_APP" -- node packages/tooling/src/operations/release-command.mjs plan --github
  runtime:
    needs: selected-release
    env: {XSAAS_APP: "\${{ needs.selected-release.outputs.app }}"}
    steps:
      - run: node packages/tooling/src/application/run.mjs --app "$XSAAS_APP" -- node packages/tooling/src/operations/release-command.mjs runtime --ready
` });
}

function engineeringRoleControls() {
  programs.push("tsconfig.engineering.json");
  contexts = {
    "apps/a/tsconfig.json": { kind: "application", namespace: "apps/a" },
    "apps/b/tsconfig.json": { kind: "application", namespace: "apps/b" },
    "tsconfig.engineering.json": { kind: "repository" },
  };
  put({ file: "tsconfig.json", source: JSON.stringify({ files: [], references: programs.map((path) => ({ path })) }) });
  // The shared test must be applicable before unused can measure invocation.
  put({ file: "tsconfig.engineering.json", source: JSON.stringify({ compilerOptions: { noEmit: true, allowJs: true, module: "esnext", moduleResolution: "bundler", target: "esnext" }, files: ["tools/neutral.mjs", "tools/neutral-private.mjs", "cases/a.test.ts"] }) });
  put({ file: "tools/neutral.mjs", source: "import { used } from './runtime.mjs'; console.log(used());" });
  put({ file: "tools/neutral-private.mjs", source: "export const notInvoked = 1;" });
  put({ file: "package.json", source: JSON.stringify({ private: true, type: "module", scripts: { neutral: "node tools/neutral.mjs" }, devDependencies: { vitest: "4.1.11" } }) });
  put({ file: ".fallowrc.json", source: JSON.stringify({ ...policy, resolve: { inputProvider: provider, programContexts: contexts } }) });
  const config = path.join(root, "engineering-selected.json");
  writeFileSync(config, JSON.stringify({ ...policy, resolve: { inputProvider: provider, programContexts: contexts, tsconfig: programs[2], programs } }));
  const result = execute({ command: binary, args: ["dead-code", "--root", root, "--config", config, "--no-type-aware", "--no-cache", "--format", "json"] });
  assert.ok([0, 1].includes(result.status), result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  assert.ok(!unusedFile({ report, file: "tools/neutral.mjs" }));
  assert.ok(unusedFile({ report, file: "tools/neutral-private.mjs" }), "Engineering P cannot make a private sibling live.");
  assert.ok(unusedFile({ report, file: "cases/a.test.ts" }), "Selected configs cannot replay in a neutral program.");
  const request = path.join(root, "three-program-request.json");
  writeFileSync(request, JSON.stringify({ root, config: path.join(root, ".fallowrc.json"), base: "main", typeAware: false, layout: { headPrograms: programs, basePrograms: programs.slice(0, 2) } }));
  const matrix = execute({ command: matrixBinary, args: [request] });
  assert.ok([0, 1].includes(matrix.status), matrix.stdout + matrix.stderr);
  const matrixReport = JSON.parse(matrix.stdout);
  const runs = matrixReport.program_runs;
  assert.equal(runs.length, 5);
  assert.deepEqual(runs.filter(({ snapshot }) => snapshot === "head").map(({ program }) => program).sort(), [...programs].sort());
  assert.deepEqual(runs.filter(({ snapshot }) => snapshot === "base").map(({ program }) => program).sort(), programs.slice(0, 2).sort());
  assert.ok(unusedFile({ report: matrixReport.dead_code, file: "vitest.uninvoked.config.mjs" }));
  assert.ok(runs.filter(({ snapshot }) => snapshot === "base").every(({ native_inputs }) => native_inputs === null));
  const neutralRun = runs.find(({ snapshot, program }) => snapshot === "head" && program === programs[2]);
  assert.ok(unusedFile({ report: neutralRun.native_raw, file: "cases/a.test.ts" }), "Compiler membership cannot replay the selected test in the neutral graph.");
  const appRun = runs.find(({ snapshot, program }) => snapshot === "head" && program === programs[0]);
  assert.ok(!unusedFile({ report: appRun.native_raw, file: "cases/a.test.ts" }));
  assert.ok(!unusedFile({ report: matrixReport.dead_code, file: "cases/a.test.ts" }), "The repository retains the actual application consumer.");
  const native = neutralRun.native_inputs;
  assert.equal(native.root, root);
  assert.equal(native.program, programs[2]);
  assert.deepEqual(native.context, { kind: "repository" });
  assert.ok(native.loads.some(({ producer }) => producer === "tools/neutral.mjs"));
  assert.ok(native.loads.every(({ tool }) => tool !== "vitest" && tool !== "api-clients"));
  put({ file: "tools/neutral.mjs", source: "import { privateApp } from '@xsaas/app/private.ts'; console.log(privateApp);" });
  put({ file: "apps/a/private.ts", source: "export const privateApp = 1;" });
  const poisoned = execute({ command: binary, args: ["dead-code", "--root", root, "--config", config, "--no-type-aware", "--no-cache", "--format", "json"] });
  assert.equal(poisoned.status, 1, poisoned.stdout + poisoned.stderr);
  assert.ok(JSON.parse(poisoned.stdout).unlisted_dependencies.some(({ package_name, imported_from, effective_severity }) => package_name === "@xsaas/app" && effective_severity === "error" && imported_from.some(({ path: file }) => file === "tools/neutral.mjs")), "Without an application alias, the native bare import must remain an undeclared dependency error.");
  put({ file: "tools/neutral.mjs", source: "import { used } from './runtime.mjs'; console.log(used());" });
}

function put({ file, source }) {
  const destination = path.join(root, file);
  mkdirSync(path.dirname(destination), { recursive: true });
  writeFileSync(destination, source);
}
function execute({ command, args }) {
  const result = spawnSync(command, args, { cwd: root, env: process.env, encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: MAX_BYTES });
  if (command === binary || command === matrixBinary) {
    process.stdout.write(`${JSON.stringify({ tool: path.basename(command), args, status: result.status, stdout: result.stdout, stderr: result.stderr })}\n`);
  }
  return result;
}
function git(args) {
  const result = execute({ command: "git", args });
  assert.equal(result.status, 0, result.stderr);
}
function selected({ app, error = false, inputProvider = provider }) {
  const config = path.join(root, "selected.json");
  writeFileSync(config, JSON.stringify({ ...policy, resolve: { inputProvider, ...(contexts ? { programContexts: contexts } : {}), tsconfig: `apps/${app}/tsconfig.json`, programs } }));
  const result = execute({ command: binary, args: ["dead-code", "--root", root, "--config", config, "--no-type-aware", "--no-cache", "--format", "json"] });
  assert.ok(error ? result.status === 2 : [0, 1].includes(result.status), result.stdout + result.stderr);
  return JSON.parse(result.stdout);
}
function unusedFile({ report, file }) {
  return report.unused_files.some(({ path }) => path === file);
}
function unusedExport({ report, file, name }) {
  return report.unused_exports.some(({ path, export_name }) => path === file && export_name === name);
}
