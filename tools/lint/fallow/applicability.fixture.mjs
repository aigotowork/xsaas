import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

const TIMEOUT_MS = 90_000;
const MAX_BYTES = 16 * 1024 * 1024;
const [binary, matrixBinary] = process.argv.slice(2);
assert.ok(isAbsolute(binary) && isAbsolute(matrixBinary));
const root = mkdtempSync(join(tmpdir(), "fallow-applicability-"));
const programs = ["apps/a/tsconfig.json", "apps/b/tsconfig.json"];
const policy = {
  entry: ["apps/*/main.ts"], workspaces: { patterns: ["packages/*"] },
  audit: { health: false, dupes: false, gate: "new-only" },
  rules: { "unused-files": "error", "unused-exports": "error", "unused-types": "error", "unresolved-imports": "error" },
  framework: [
    { name: "native-command-loader", detection: { type: "fileExists", pattern: "runner.mjs" }, entryPointRole: "runtime", entryConsumers: ["runner.mjs"], entryPoints: ["tools/loaded.mjs"] },
    { name: "documented-contract", detection: { type: "fileExists", pattern: "apps/a/public.ts" }, entryPointRole: "runtime", entryPoints: ["apps/a/public.ts"] },
  ],
};
try {
  put({ file: "package.json", source: JSON.stringify({ private: true, type: "module", scripts: { a: "node runner.mjs --app a" }, dependencies: { vitest: "1.0.0", "drizzle-orm": "1.0.0" } }) });
  put({ file: "tsconfig.json", source: JSON.stringify({ files: [], references: programs.map((path) => ({ path })) }) });
  for (const app of ["a", "b"]) {
    put({ file: `apps/${app}/tsconfig.json`, source: JSON.stringify({ compilerOptions: { allowJs: true, strict: true, module: "esnext", moduleResolution: "bundler", target: "esnext", skipLibCheck: true, paths: { "@app/*": ["./*"] } }, include: ["./**/*.ts", ...(app === "a" ? ["../../packages/private/src/a-only/**/*.ts", "../../vitest.integration.config.ts"] : [])] }) });
    put({ file: `apps/${app}/main.ts`, source: `import { common } from '../../shared/common'; ${app === "a" ? "import { optional } from '../../packages/private/src/a-only/optional'; console.log(optional);" : ""} console.log(common);` });
  }
  put({ file: "shared/common.ts", source: "export const common = 1; export const unusedShared = 2;" });
  put({ file: "packages/private/package.json", source: JSON.stringify({ name: "private-implementation", private: true, exports: { "./*": "./src/*" } }) });
  put({ file: "packages/private/src/a-only/optional.ts", source: "import { billing } from '@app/billing'; export const optional = billing; export type PrivateUnused = { unused: true };" });
  put({ file: "packages/private/src/a-only/included-dead.ts", source: "export const notLiveness = 0;" });
  put({ file: "apps/a/billing.ts", source: "export const billing = 1;" });
  put({ file: "apps/a/public.ts", source: "export type DependencyPort = { read(): string }; export { create } from './service';" });
  put({ file: "apps/a/service.ts", source: "export function create() { return 1; } export type PrivatePort = { unused: true };" });
  put({ file: "runner.mjs", source: "import { spawnSync } from 'node:child_process'; spawnSync(process.execPath, ['tools/loaded.mjs']);" });
  put({ file: "tools/loaded.mjs", source: "export const loaded = 1;" });
  put({ file: "tools/orphan.mjs", source: "export const orphan = 1;" });
  put({ file: "vitest.integration.config.ts", source: "declare function defineConfig<T>(config: T): T; export default defineConfig(async () => ({ test: { include: ['./cases/*.test.ts'], setupFiles: ['./setup/apply-d1-migrations.ts'] } }));" });
  put({ file: "setup/apply-d1-migrations.ts", source: "console.log('actual setup');" });
  put({ file: "setup/unused-sibling.ts", source: "export const unusedSetup = 0;" });
  put({ file: "apps/a/db/drizzle.config.ts", source: "export default { schema: './schema/index.ts' };" });
  put({ file: "apps/a/db/schema/index.ts", source: "export { table } from './table';" });
  put({ file: "apps/a/db/schema/table.ts", source: "import { name } from './helper'; export const table = { name };" });
  put({ file: "apps/a/db/schema/helper.ts", source: "export const name = 'records'; export const privateSchemaHelper = 0;" });
  put({ file: "apps/a/db/schema/unimported.ts", source: "export const notATableConsumer = 0;" });
  put({ file: ".fallowrc.json", source: JSON.stringify(policy) });
  git(["init", "-b", "main"]); git(["add", "."]);
  git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "actual program applicability"]);

  const a = selected({ app: "a" });
  assert.equal(a.unresolved_imports.length, 0);
  assert.ok(a.unused_files.some(({ path }) => path === "packages/private/src/a-only/included-dead.ts"), "Compiler inclusion and a private wildcard grant no liveness.");
  assert.ok(!a.unused_types.some(({ export_name }) => export_name === "DependencyPort"), "The exact documented public namespace preserves its dependency contract.");
  assert.ok(a.unused_types.some(({ export_name }) => export_name === "PrivatePort"), "A private helper type does not acquire public namespace credit.");
  assert.ok(!a.unused_files.some(({ path }) => path === "setup/apply-d1-migrations.ts"));
  assert.ok(!a.unused_exports.some(({ path, export_name }) => path === "apps/a/db/schema/table.ts" && export_name === "table"));
  assert.ok(a.unused_exports.some(({ export_name }) => export_name === "privateSchemaHelper"));
  assert.ok(a.unused_files.some(({ path }) => path === "apps/a/db/schema/unimported.ts"));
  assert.ok(!a.unused_files.some(({ path }) => path === "tools/loaded.mjs"));
  const b = selected({ app: "b" });
  assert.equal(b.unresolved_imports.length, 0);
  assert.ok(!JSON.stringify(b).includes("packages/private/src/a-only/"), "B neither roots nor queries an A-only implementation.");
  assert.equal(b._meta.type_aware.identity.completeness, "complete");

  const nativeB = selected({ app: "b", semantic: false });
  assert.equal(nativeB.unresolved_imports.length, 0);
  assert.ok(!nativeB.unused_files.some(({ path }) => path.startsWith("packages/private/src/a-only/")), "Disabling symbol queries retains native program applicability.");
  const inherited = matrix({ name: "inherited" });
  assert.equal(inherited.status, 0, inherited.stdout + inherited.stderr);
  const inheritedReport = JSON.parse(inherited.stdout);
  for (const path of ["tools/orphan.mjs", "setup/unused-sibling.ts"]) {
    assert.ok(inheritedReport.dead_code.unused_files.some((finding) => finding.path === path && finding.introduced === false), "Unowned ordinary U sources remain governed.");
  }
  assert.equal(inheritedReport.program_runs.length, 4);
  assert.ok(inheritedReport.program_runs.every(({ raw }) => raw._meta.type_aware.identity.completeness === "complete"));
  put({ file: "tools/new-orphan.mjs", source: "export const newOrphan = 1;" });
  const orphan = matrix({ name: "introduced-orphan" });
  assert.equal(orphan.status, 1);
  assert.ok(JSON.parse(orphan.stdout).dead_code.unused_files.some(({ path, introduced }) => path === "tools/new-orphan.mjs" && introduced === true));

  const bMain = readFileSync(join(root, "apps/b/main.ts"), "utf8");
  put({ file: "apps/b/main.ts", source: `${bMain} import { optional } from '../../packages/private/src/a-only/optional'; console.log(optional);` });
  const realConsumer = selected({ app: "b" });
  assert.ok(realConsumer.unresolved_imports.some(({ specifier }) => specifier === "@app/billing"), "A new real B consumer must retain B's missing target.");
  put({ file: "apps/b/main.ts", source: bMain });
  const manifest = JSON.parse(readFileSync(join(root, "package.json"), "utf8"));
  manifest.scripts.unbound = "node unbound.mjs";
  put({ file: "package.json", source: JSON.stringify(manifest) }); put({ file: "unbound.mjs", source: "console.log('no declared application context');" });
  for (const semantic of [false, true]) {
    const uncovered = matrix({ name: `unowned-execution-${semantic}`, semantic });
    assert.equal(uncovered.status, 2, uncovered.stdout + uncovered.stderr);
    const error = JSON.parse(uncovered.stdout);
    assert.equal(error.code, "FALLOW_PROGRAM_COVERAGE_FAILED");
    assert.match(error.error, /unbound\.mjs/u);
    assert.ok(!Object.hasOwn(error, "verdict"));
  }
  process.stdout.write("Configured applicability, native loaders, U orphans and coverage refusal controls passed.\n");
} finally {
  rmSync(root, { recursive: true, force: true });
}

function put({ file, source }) {
  const target = join(root, file);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, source);
}
function execute({ command, args }) {
  return spawnSync(command, args, { cwd: root, encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: MAX_BYTES, env: process.env });
}
function git(args) {
  const result = execute({ command: "git", args });
  assert.equal(result.status, 0, result.stderr);
}
function selected({ app, semantic = true }) {
  const path = join(root, `selected-${app}.json`);
  writeFileSync(path, JSON.stringify({ ...policy, resolve: { tsconfig: `apps/${app}/tsconfig.json`, programs } }));
  const refinement = semantic ? ["--type-aware", "--type-aware-project", `apps/${app}/tsconfig.json`, "--type-aware-require", "complete"] : ["--no-type-aware"];
  const result = execute({ command: binary, args: ["dead-code", "--root", root, "--config", path, ...refinement, "--no-cache", "--format", "json"] });
  assert.ok(result.status === 0 || result.status === 1, result.stdout + result.stderr);
  const report = JSON.parse(result.stdout);
  if (semantic) {
    assert.equal(report._meta.type_aware.identity.completeness, "complete", result.stdout);
  }
  return report;
}
function matrix({ name, semantic = true }) {
  const request = join(root, `${name}.json`);
  writeFileSync(request, JSON.stringify({ root, config: join(root, ".fallowrc.json"), base: "main", typeAware: semantic, layout: { headPrograms: programs, basePrograms: programs } }));
  return execute({ command: matrixBinary, args: [request] });
}
