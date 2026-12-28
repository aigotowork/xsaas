import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { globSync, mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { dirname, isAbsolute, join, relative } from "node:path";
import { parse } from "jsonc-parser";
import { applicationTestPaths, checkApplication } from "../../scripts/checks/application.mjs";

const COMMAND_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 2 * 1024 * 1024;
const hiddenEntry = ".controller/maintained/entry.mjs";
const historicalEntry = ".controller/history/receipt.mjs";
const buildSource = "packages/tooling/src/build/content/plugin.ts";
const unusedBuildSource = "packages/tooling/src/build/unused-control.ts";
const publicSiteEntry = "packages/saas-server/src/modules/public-site/index.ts";
const publicSiteSource = "packages/saas-server/src/modules/public-site/discovery.ts";
const machineRoutes = [
  { path: "apps/starter/host/src/app/.well-known/change-password/route.ts", name: "getChangePasswordPath" },
  { path: "apps/starter/host/src/app/.well-known/security.txt/route.ts", name: "buildSecurityTxt" },
];
const machineRouteWitnesses = ["src/machine-password-only.mjs", "src/machine-security-only.mjs"];
const machineRouteInputs = [publicSiteEntry, publicSiteSource, ...machineRoutes.map((route) => route.path), ...machineRouteWitnesses];
const selectedApps = ["starter", "example"].map((id) => ({
  id,
  hostEntry: `apps/${id}/host/src/entry.mjs`,
  liveSource: `apps/${id}/generated/browser/selected.mjs`,
  unusedSource: `apps/${id}/generated/browser/unused-sibling.mjs`,
  contracts: `apps/${id}/server/contracts.ts`,
  contractWitness: `src/contract-inputs/${id}.mjs`,
  adminEntry: `apps/${id}/admin/src/index.mjs`,
  aliasSpecifier: "@xsaas/app/generated/browser/selected.mjs",
}));
const sharedSelectedSource = "packages/selected-runtime/src/index.mjs";

// Explicit native probe: it runs only against a disposable Git root, never the repository graph.
const binary = process.argv[2];
assert.ok(binary && isAbsolute(binary), "Pass the absolute path to an already installed Fallow binary.");
const errors = [];
const config = parse(readFileSync(new URL("../../.fallowrc.jsonc", import.meta.url), "utf8"), errors);
assert.deepEqual(errors, [], "Root Fallow config must be valid JSONC.");
const workspace = parseYaml(readFileSync(new URL("../../pnpm-workspace.yaml", import.meta.url), "utf8"));
assert.deepEqual(config.workspaces.patterns, ["scripts", ...workspace.packages]);
const scriptsPackage = JSON.parse(readFileSync(new URL("../../scripts/package.json", import.meta.url), "utf8"));
assert.equal(scriptsPackage.private, true, "Internal scripts inherit root dependency declarations.");
const tooling = config.framework.find((plugin) => plugin.name === "repository-tooling");
const browserTests = config.framework.find((plugin) => plugin.name === "api-key-browser-tests");
const nativeTests = config.framework.find((plugin) => plugin.name === "native-unit-tests");
const standaloneTests = config.framework.find((plugin) => plugin.name === "standalone-development-tests");
assert.equal(tooling.entryPointRole, "support");
assert.equal(browserTests.entryPointRole, "test");
assert.equal(nativeTests.entryPointRole, "test");
assert.equal(standaloneTests.entryPointRole, "test");
assert.deepEqual(nativeTests.entryPoints, applicationTestPaths({ application: checkApplication() }).unitNative);
assert.ok(config.ignorePatterns.includes("!packages/tooling/src/build/**"));
assert.ok(tooling.entryPoints.includes("apps/*/server/contracts.ts"));
const repository = fileURLToPath(new URL("../../", import.meta.url));
const hostManifest = JSON.parse(readFileSync(join(checkApplication().hostRoot, "package.json"), "utf8"));
const pathEntries = [...new Set([tooling, browserTests, nativeTests, standaloneTests].flatMap((plugin) => plugin.entryPoints).flatMap((pattern) => {
  const entries = globSync(pattern, { cwd: repository, exclude: ["**/node_modules/**", "**/.cache/**", "**/.build/**"] });
  assert.ok(entries.length > 0, "Declared entry pattern has an existing source: " + pattern);
  return entries;
}))];
const ordinaryPathEntries = pathEntries.filter((path) => !selectedApps.some((app) => path === app.contracts));
for (const path of pathEntries) {
  assert.ok(readFileSync(new URL(`../../${path}`, import.meta.url)).length > 0, `Declared entry exists: ${path}`);
}
const root = mkdtempSync(join(tmpdir(), "fallow-inputs-"));

try {
  put({ path: "package.json", source: JSON.stringify({ name: "input-fixture", private: true, type: "module", dependencies: { "fixture-shared": "1.0.0", "drizzle-orm": "1.0.0" }, scripts: { start: "node app.mjs", pack: "node scripts/checks/run.mjs 120 node packages/tooling/src/codegen/pack-api-clients.mjs" } }) });
  put({ path: "node_modules/fixture-shared/package.json", source: JSON.stringify({ name: "fixture-shared", version: "1.0.0", type: "module", main: "index.mjs" }) });
  put({ path: "node_modules/fixture-shared/index.mjs", source: "export default 1;\n" });
  put({ path: "pnpm-workspace.yaml", source: "packages:\n  - packages/library\n" });
  const libraryManifest = { name: "fixture-library", version: "1.0.0", private: false, type: "module", exports: "./index.mjs" };
  put({ path: "packages/library/package.json", source: JSON.stringify(libraryManifest) });
  put({ path: "packages/library/index.mjs", source: "import shared from 'fixture-shared'; export const libraryValue = shared;\n" });
  put({ path: "drizzle.config.ts", source: "export default { schema: './db/schema.ts', out: './drizzle' };\n" });
  put({ path: "db/schema.ts", source: "import { sqliteTable, text } from 'drizzle-orm/sqlite-core'; import { tableName } from './schema-helper.ts'; export const users = sqliteTable(tableName, { id: text('id') });\n" });
  put({ path: "db/schema-helper.ts", source: "export const tableName = 'users'; export const privateSchemaHelper = 0;\n" });
  put({ path: "db/non-schema.ts", source: "export const unrelatedTable = {};\n" });
  put({ path: "app.mjs", source: `import { buildValue } from './${buildSource}'; console.log('application', buildValue);\n` });
  put({ path: buildSource, source: "import { buildValue } from '../../../../../src/build-only.mjs'; export { buildValue }; export const unusedBuildHelper = 0;\n" });
  put({ path: unusedBuildSource, source: "export const unusedBuildValue = 0;\n" });
  put({ path: "src/build-only.mjs", source: "export const buildValue = 1;\n" });
  put({ path: "apps/starter/host/package.json", source: JSON.stringify({ name: "fixture-machine-host", private: true, type: "module", dependencies: { next: hostManifest.dependencies.next } }) });
  put({ path: publicSiteEntry, source: "export { getChangePasswordPath, buildSecurityTxt } from './discovery.ts';\n" });
  put({ path: publicSiteSource, source: "import { passwordPath } from '../../../../../src/machine-password-only.mjs'; import { securityText } from '../../../../../src/machine-security-only.mjs'; export function getChangePasswordPath() { return passwordPath; } export function buildSecurityTxt() { return securityText; } export function unusedMachineRouteHelper() { return 0; }\n" });
  put({ path: "src/machine-password-only.mjs", source: "export const passwordPath = '/reset-password';\n" });
  put({ path: "src/machine-security-only.mjs", source: "export const securityText = 'Contact: https://example.test/feedback';\n" });
  for (const route of machineRoutes) {
    const specifier = relative(dirname(route.path), publicSiteEntry).replaceAll("\\", "/");
    put({ path: route.path, source: `import { ${route.name} } from '${specifier}'; export function GET() { return new Response(${route.name}()); }\n` });
  }
  const scriptManifest = { name: "fixture-scripts", type: "module", scripts: { verify: "node runner.mjs" } };
  put({ path: "scripts/package.json", source: JSON.stringify(scriptManifest) });
  put({ path: "scripts/checks/run.mjs", source: "console.log('supervisor');\n" });
  put({ path: "scripts/checks/unit.mjs", source: "console.log('native unit discovery');\n" });
  // Native tooling may inherit root dependencies even while the separate library is public.
  put({ path: "scripts/runner.mjs", source: "import shared from 'fixture-shared'; import '../packages/tooling/src/setup/ui/frontend/main.tsx'; import { scriptValue } from '../src/script-only.mjs'; console.log(shared, scriptValue);\n" });
  put({ path: "packages/tooling/src/setup/ui/frontend/main.tsx", source: "import shared from 'fixture-shared'; console.log(shared);\n" });
  for (const [index, path] of ordinaryPathEntries.entries()) {
    const dependency = `src/entry-evidence/${index}.mjs`;
    const specifier = relative(dirname(path), dependency).replaceAll("\\", "/");
    put({ path, source: `import { entryValue } from ${JSON.stringify(specifier.startsWith(".") ? specifier : `./${specifier}`)}; console.log(entryValue);\n` });
    put({ path: dependency, source: `export const entryValue = ${index};\n` });
  }
  put({ path: "node_modules/fixture-host-framework/package.json", source: JSON.stringify({ name: "fixture-host-framework", version: "1.0.0", type: "module", exports: "./index.mjs", peerDependencies: { react: "*" } }) });
  put({ path: "node_modules/fixture-host-framework/index.mjs", source: "import React from 'react'; export default React;\n" });
  put({ path: "node_modules/vinext/package.json", source: JSON.stringify({ name: "vinext", version: "1.0.0", type: "module", exports: "./index.mjs" }) });
  put({ path: "node_modules/vinext/index.mjs", source: "export default {};\n" });
  put({ path: "node_modules/react/package.json", source: JSON.stringify({ name: "react", version: "19.0.0", type: "module", exports: "./index.mjs" }) });
  put({ path: "node_modules/react/index.mjs", source: "export default {};\n" });
  put({ path: "node_modules/fixture-unused-host-framework/package.json", source: JSON.stringify({ name: "fixture-unused-host-framework", version: "1.0.0", type: "module", exports: "./index.mjs" }) });
  put({ path: "node_modules/fixture-unused-host-framework/index.mjs", source: "export default 'unused-host-framework';\n" });
  put({ path: sharedSelectedSource, source: "import { selectedValue } from '@xsaas/app/generated/browser/selected.mjs'; export const sharedValue = selectedValue;\n" });
  put({ path: "tsconfig.json", source: JSON.stringify({ files: [], references: selectedApps.map((app) => ({ path: `./apps/${app.id}/tsconfig.json` })) }) });
  for (const app of selectedApps) {
    put({ path: `apps/${app.id}/package.json`, source: JSON.stringify({ name: `fixture-${app.id}`, private: true, type: "module" }) });
    put({ path: `apps/${app.id}/tsconfig.json`, source: JSON.stringify({ compilerOptions: { allowJs: true, paths: { "@xsaas/app/*": ["./*"] } }, include: ["host/src/**/*.mjs", "admin/src/**/*.mjs", "generated/**/*.mjs"] }) });
    const frameworkDependencies = { react: "19.0.0", "fixture-host-framework": "1.0.0", "fixture-unused-host-framework": "1.0.0" };
    put({ path: `apps/${app.id}/host/package.json`, source: JSON.stringify({ name: `fixture-${app.id}-host`, private: true, type: "module", dependencies: { ...(app.id === "starter" ? { next: hostManifest.dependencies.next } : {}), vinext: "1.0.0", ...frameworkDependencies } }) });
    put({ path: `apps/${app.id}/admin/package.json`, source: JSON.stringify({ name: `fixture-${app.id}-admin`, private: true, type: "module", dependencies: { "fixture-host-framework": "1.0.0" } }) });
    const sharedSpecifier = relative(dirname(app.hostEntry), sharedSelectedSource).replaceAll("\\", "/");
    put({ path: app.hostEntry, source: `import framework from '@xsaas/app/admin/src/index.mjs'; import { sharedValue } from '${sharedSpecifier}'; console.log(framework, sharedValue);\n` });
    put({ path: app.adminEntry, source: "import framework from 'fixture-host-framework'; export default framework;\n" });
    put({ path: app.liveSource, source: `export const selectedValue = '${app.id}';\n` });
    put({ path: `apps/${app.id}/generated/browser/${app.id}-only.mjs`, source: `export const selectedValue = '${app.id}-only';\n` });
    put({ path: app.unusedSource, source: `export const unusedValue = '${app.id}-unused';\n` });
    const contractSpecifier = relative(dirname(app.contracts), app.contractWitness).replaceAll("\\", "/");
    put({ path: app.contracts, source: `export { publicContractDomains, adminContractDomains, browserContractDomains } from '${contractSpecifier}';\n` });
    put({ path: app.contractWitness, source: "export const publicContractDomains = {}; export const adminContractDomains = {}; export const browserContractDomains = {}; export const unusedContractHelper = 0;\n" });
  }
  put({ path: hiddenEntry, source: "import { hiddenValue } from '../../src/hidden-only.mjs'; console.log(hiddenValue);\n" });
  put({ path: historicalEntry, source: "import { historyValue } from '../../src/history-only.mjs'; console.log(historyValue);\n" });
  put({ path: "src/script-only.mjs", source: "export const scriptValue = 1;\n" });
  put({ path: "src/hidden-only.mjs", source: "export const hiddenValue = 2;\n" });
  put({ path: "src/history-only.mjs", source: "export const historyValue = 3;\n" });
  put({ path: "src/unused-control.mjs", source: "export const unusedValue = 4;\n" });
  run({ command: "git", args: ["init", "--quiet"] });
  run({ command: "git", args: ["add", "."] });
  run({ command: binary, args: ["--version"] });

  const baseline = probe({ name: "undeclared-script-and-hidden-entry", workspaces: undefined });
  assert.ok(baseline.workspaces.workspace_diagnostics.some((item) => item.path === "scripts" && item.kind === "undeclared-workspace"));
  assert.ok(!baseline.workspaces.workspaces.some((item) => item.path === "scripts"));
  assert.ok(unusedPaths(baseline.dead).includes("src/hidden-only.mjs"));
  assert.ok(!baseline.workspaces.workspaces.some((item) => item.path === "apps/starter/host"));
  for (const path of machineRouteInputs) {
    assert.ok(unusedPaths(baseline.dead).includes(path), `Undeclared native host leaves the discovered route chain unused: ${path}`);
  }

  const corrected = probe({ name: "declared-script-and-hidden-entry", workspaces: config.workspaces });
  assert.ok(corrected.workspaces.workspaces.some((item) => item.path === "scripts"));
  assert.ok(!corrected.workspaces.workspace_diagnostics.some((item) => item.path === "scripts" && item.kind === "undeclared-workspace"));
  assert.ok(!unusedPaths(corrected.dead).includes("scripts/runner.mjs"));
  assert.ok(!unusedPaths(corrected.dead).includes("src/script-only.mjs"));
  assert.ok(corrected.dead.unlisted_dependencies.some((item) => item.package_name === "fixture-shared"));
  assert.ok(unusedPaths(corrected.dead).includes("tools/design-system-workbench/prototype/main.tsx"));
  assert.ok(unusedPaths(corrected.dead).includes("packages/tooling/src/codegen/pack-api-clients.mjs"));
  assert.ok(unusedPaths(corrected.dead).includes("src/hidden-only.mjs"));
  assert.ok(corrected.dead.workspace_diagnostics.some((item) => item.path === ".controller" && item.kind === "skipped-source-dotdir"));
  assert.ok(corrected.dead.workspace_diagnostics.some((item) => item.path === "packages/tooling/src/build" && item.kind === "excluded-by-default-ignore"));
  assert.ok(unusedPaths(corrected.dead).includes("src/build-only.mjs"), "Default traversal omits the actual build-source consumer.");
  assert.ok(corrected.workspaces.workspaces.some((item) => item.path === "apps/starter/host"));
  assert.ok(corrected.dead.entry_points.sources.plugin >= machineRoutes.length, "Plugin discovery includes both machine routes alongside independent Drizzle entries.");
  for (const path of machineRouteInputs) {
    assert.ok(!unusedPaths(corrected.dead).includes(path), `Declared native host credits its hidden route chain without traversal overrides: ${path}`);
  }
  assert.ok(corrected.dead.unused_exports.some((item) => item.path === publicSiteSource && item.export_name === "unusedMachineRouteHelper"));

  const traversed = probe({ name: "native-build-source-traversal", workspaces: config.workspaces, ignorePatterns: config.ignorePatterns });
  for (const path of [buildSource, "src/build-only.mjs", ...machineRouteInputs]) {
    assert.ok(!unusedPaths(traversed.dead).includes(path), `Native discovery credits the actual source: ${path}`);
  }
  assert.ok(!traversed.dead.workspace_diagnostics.some((item) => item.path === "packages/tooling/src/build" && item.kind === "excluded-by-default-ignore"));
  assert.ok(unusedPaths(traversed.dead).includes(unusedBuildSource));
  assert.ok(traversed.dead.unused_exports.some((item) => item.path === buildSource && item.export_name === "unusedBuildHelper"));
  assert.ok(traversed.dead.unused_exports.some((item) => item.path === publicSiteSource && item.export_name === "unusedMachineRouteHelper"));
  for (const route of machineRoutes) {
    assert.ok(!traversed.dead.unused_exports.some((item) => [publicSiteEntry, publicSiteSource].includes(item.path) && item.export_name === route.name));
  }

  // This opt-in belongs only to the fixture; real task history stays outside normal discovery.
  const included = probe({ name: "exact-hidden-source-opt-in", workspaces: config.workspaces, ignorePatterns: [`!${hiddenEntry}`] });
  assert.ok(!unusedPaths(included.dead).includes("src/hidden-only.mjs"));
  put({ path: "scripts/package.json", source: JSON.stringify({ ...scriptManifest, private: scriptsPackage.private }) });
  // Public runtime imports require their own declaration; private packages may inherit ancestors.
  put({ path: "packages/library/package.json", source: JSON.stringify({ ...libraryManifest, private: true }) });
  const registered = probe({ name: "private-tooling-and-path-loaded-entries", workspaces: config.workspaces, framework: config.framework, ignorePatterns: config.ignorePatterns });
  assert.ok(!registered.dead.unlisted_dependencies.some((item) => item.package_name === "fixture-shared"));
  assert.ok(unusedPaths(registered.dead).includes("src/hidden-only.mjs"));
  for (const [index, path] of ordinaryPathEntries.entries()) {
    assert.ok(!unusedPaths(registered.dead).includes(path), `Declared entry is reachable: ${path}`);
    assert.ok(!unusedPaths(registered.dead).includes(`src/entry-evidence/${index}.mjs`), `Declared entry credits its import: ${path}`);
  }
  for (const app of selectedApps) {
    assert.ok(unusedPaths(traversed.dead).includes(app.contracts), `Undeclared loader input stays unused: ${app.contracts}`);
    assert.ok(unusedPaths(traversed.dead).includes(app.contractWitness));
    assert.ok(!unusedPaths(registered.dead).includes(app.contracts), `Supported native loader input is reachable: ${app.contracts}`);
    assert.ok(!unusedPaths(registered.dead).includes(app.contractWitness));
    assert.ok(registered.dead.unused_exports.some((item) => item.path === app.contractWitness && item.export_name === "unusedContractHelper"));
  }
  assert.ok(!unusedPaths(registered.dead).includes("db/schema.ts"), "Drizzle's native schema entry must credit its table exports.");
  assert.ok(!registered.dead.unused_exports.some((item) => item.path === "db/schema.ts" && item.export_name === "users"), "Drizzle reads the declared schema export namespace.");
  assert.ok(registered.dead.unused_exports.some((item) => item.path === "db/schema-helper.ts" && item.export_name === "privateSchemaHelper"), "Drizzle's schema consumer does not root private helpers.");
  assert.ok(unusedPaths(registered.dead).includes("db/non-schema.ts"), "A sibling outside Drizzle's schema stays unused.");
  for (const app of selectedApps) {
    const selected = probe({
      name: `selected-alias-${app.id}`,
      workspaces: config.workspaces,
      // Keep contract support roots separate: they must not manufacture selected-alias credit.
      framework: [],
      ignorePatterns: config.ignorePatterns,
      entry: [hiddenEntry, app.hostEntry],
      application: app.id,
      tsconfig: `apps/${app.id}/tsconfig.json`,
    });
    const unused = unusedPaths(selected.dead);
    assert.ok(!unused.includes(app.hostEntry), `The actual-shaped ${app.id} Host entry is rooted.`);
    assert.ok(!unused.includes(sharedSelectedSource), "The shared source is reached by a real relative import.");
    assert.ok(!unused.includes(app.liveSource), `Selected alias must reach the ${app.id} generated source.`);
    assert.ok(!unused.includes(app.adminEntry), `Selected alias must reach the ${app.id} Admin entry.`);
    for (const candidate of selectedApps) {
      assert.ok(unused.includes(candidate.unusedSource), `Genuine unused sibling stays visible: ${candidate.unusedSource}`);
      if (candidate.id !== app.id) {
        assert.ok(unused.includes(candidate.liveSource), `Unselected generated source stays unused: ${candidate.liveSource}`);
        assert.ok(unused.includes(candidate.adminEntry), `Unselected Admin entry stays unused: ${candidate.adminEntry}`);
      }
    }
    const unusedHostDependencies = selected.dead.unused_dependencies.filter((item) => item.package_name === "fixture-unused-host-framework");
    assert.ok(unusedHostDependencies.length > 0, "The Host's genuinely unused dependency must remain a finding.");
    const hostFrameworkFindings = selected.dead.unused_dependencies.filter((item) => item.package_name === "fixture-host-framework");
    const aliasObservations = selected.dead.unresolved_imports.filter((item) => JSON.stringify(item).includes(app.aliasSpecifier));
    assert.deepEqual(aliasObservations, [], "The selected application alias must resolve natively.");
    assert.deepEqual(hostFrameworkFindings, [], "The selected Admin importer must credit its real Host dependency.");
    process.stdout.write(`${JSON.stringify({ case: `selected-alias-${app.id}`, application: app.id, aliasSpecifier: app.aliasSpecifier,
      aliasReachability: { unresolved: aliasObservations, targets: selectedApps.map((candidate) => ({ application: candidate.id, source: candidate.liveSource, reachable: !unused.includes(candidate.liveSource), adminReachable: !unused.includes(candidate.adminEntry) })) },
      hostFrameworkDependency: { manifestConsumer: app.adminEntry, unusedFindings: hostFrameworkFindings, unusedSiblingFindings: unusedHostDependencies },
    })}\n`);
    const other = selectedApps.find((candidate) => candidate.id !== app.id);
    const missingSpecifier = `@xsaas/app/generated/browser/${other.id}-only.mjs`;
    put({ path: sharedSelectedSource, source: `import { selectedValue } from '${missingSpecifier}'; export const sharedValue = selectedValue;\n` });
    const missing = probe({ name: `selected-alias-missing-${app.id}`, workspaces: config.workspaces, framework: [], ignorePatterns: config.ignorePatterns, entry: [hiddenEntry, app.hostEntry], application: app.id, tsconfig: `apps/${app.id}/tsconfig.json` });
    assert.ok(missing.dead.unresolved_imports.some((item) => JSON.stringify(item).includes(missingSpecifier)), "An explicitly selected missing alias must not fall back to another application's target.");
    assert.ok(unusedPaths(missing.dead).includes(`apps/${other.id}/generated/browser/${other.id}-only.mjs`), "An unselected fallback target cannot get use credit.");
    put({ path: sharedSelectedSource, source: "import { selectedValue } from '@xsaas/app/generated/browser/selected.mjs'; export const sharedValue = selectedValue;\n" });
  }
  put({ path: ".fallowrc.jsonc", source: JSON.stringify({ workspaces: config.workspaces, resolve: { tsconfig: "apps/missing/tsconfig.json" } }) });
  run({ command: binary, args: ["dead-code", "--root", root, "--format", "json", "--no-cache", "--no-type-aware"], allowedStatuses: [2] });
  for (const result of [baseline, corrected, traversed, included, registered]) {
    const unused = unusedPaths(result.dead);
    assert.ok(unused.includes("src/history-only.mjs"));
    assert.ok(unused.includes("src/unused-control.mjs"));
    assert.ok(!unused.includes(historicalEntry));
  }
  process.stdout.write("Fallow input fixture assertions passed.\n");
} finally {
  rmSync(root, { recursive: true, force: true });
  process.stdout.write(`Removed isolated fixture ${root}\n`);
}

function probe({ name, workspaces, ignorePatterns = [], framework = [], entry = [hiddenEntry], application, tsconfig }) {
  put({ path: ".fallowrc.jsonc", source: JSON.stringify({ workspaces, framework, entry, resolve: tsconfig ? { tsconfig } : undefined, dynamicallyLoaded: [hiddenEntry, "packages/tooling/src/setup/ui/frontend/main.tsx"], ignorePatterns }) });
  process.stdout.write(`Fixture case: ${name}\n`);
  const common = ["--root", root, "--config", join(root, ".fallowrc.jsonc"), "--format", "json", "--no-cache", "--threads", "1", "--no-type-aware", "--no-production"];
  const workspacesOutput = run({ command: binary, args: ["list", "--workspaces", ...common], application });
  const deadOutput = run({ command: binary, args: ["dead-code", ...common], allowedStatuses: [0, 1], application });
  return { workspaces: JSON.parse(workspacesOutput), dead: JSON.parse(deadOutput) };
}

function unusedPaths(report) {
  assert.equal(report.kind, "dead-code");
  return report.unused_files.map((item) => item.path);
}

function put({ path, source }) {
  const destination = join(root, path);
  mkdirSync(dirname(destination), { recursive: true });
  writeFileSync(destination, source);
}

function run({ command, args, allowedStatuses = [0], application }) {
  const started = Date.now();
  const result = spawnSync(command, args, {
    cwd: root,
    encoding: "utf8",
    timeout: COMMAND_TIMEOUT_MS,
    maxBuffer: MAX_OUTPUT_BYTES,
    env: { ...process.env, ...(application ? { XSAAS_APP: application } : {}), RAYON_NUM_THREADS: "1", FALLOW_TYPE_AWARE: "false", FALLOW_TELEMETRY_DISABLED: "1" },
  });
  process.stdout.write(`${JSON.stringify({ command, args, cwd: root, status: result.status, signal: result.signal, error: result.error?.message, durationMs: Date.now() - started, stdout: result.stdout, stderr: result.stderr })}\n`);
  assert.ifError(result.error);
  assert.ok(allowedStatuses.includes(result.status), "Native fixture command failed; inspect retained stdout/stderr.");
  return result.stdout;
}
