import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

const NATIVE_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const binary = process.argv[2];
assert.ok(binary && isAbsolute(binary), "Pass the absolute source-patched Fallow binary.");
const directory = mkdtempSync(join(tmpdir(), "fallow-historical-program-"));
const root = join(directory, "repository");
const configPath = join(root, ".fallowrc.json");
const selected = "apps/selected/tsconfig.json";

try {
  put({ path: "package.json", source: JSON.stringify({ private: true, type: "module", main: "src/main.ts" }) });
  put({ path: "tsconfig.json", source: JSON.stringify({ compilerOptions: { paths: { "@selected/value": ["./src/value.ts"] } }, include: ["src/**/*.ts"] }) });
  put({ path: "src/main.ts", source: "import { used } from './shared'; console.log(used);\n" });
  put({ path: "src/value.ts", source: "export const value = 1;\n" });
  const shared = "import { value } from '@selected/value'; export const used = value; export const legacyUnused = 1;\n";
  put({ path: "src/shared.ts", source: shared });
  writeFileSync(join(directory, "outside.json"), "{}");
  symlinkSync(join(directory, "outside.json"), join(root, "outside-program.json"));
  git(["init", "-b", "main"]);
  git(["add", "."]);
  git(["-c", "user.email=fixture@example.invalid", "-c", "user.name=Fixture", "-c", "commit.gpgsign=false", "commit", "-m", "Historical root program"]);

  unlinkSync(join(root, "src/value.ts"));
  put({ path: selected, source: JSON.stringify({ extends: "../../tsconfig.json", compilerOptions: { paths: { "@selected/value": ["./value.ts"] } }, include: ["../../src/**/*.ts", "./value.ts"] }) });
  put({ path: "apps/selected/value.ts", source: "export const value = 2;\n" });
  put({ path: "src/shared.ts", source: `// The shared importer retains its historical identity.\n${shared}` });

  if (process.argv.includes("--diagnose")) {
    const compiler = join(dirname(process.env.FALLOW_TYPE_AWARE_BIN), "node_modules/typescript/bin/tsc");
    const result = spawnSync(process.execPath, [compiler, "--project", join(root, selected), "--noEmit", "--pretty", "false"], { cwd: root, encoding: "utf8", timeout: NATIVE_TIMEOUT_MS });
    process.stdout.write(`${JSON.stringify({ name: "selected-ts7-diagnostics", status: result.status, stdout: result.stdout, stderr: result.stderr })}\n`);
    assert.ifError(result.error);
  } else {
  const noMapping = probe({ name: "no-implicit-historical-program" });
  assert.equal(noMapping.status, 2, "A missing head program in the historical tree must fail.");
  assert.match(noMapping.stdout + noMapping.stderr, /tsconfig/iu);

  for (const semantic of [false, true]) {
    const inherited = probe({ name: semantic ? "strict-inherited" : "native-inherited", baseTsconfig: "tsconfig.json", semantic });
    assert.equal(inherited.status, 0, inherited.stderr);
    const report = JSON.parse(inherited.stdout);
    assert.equal(report.attribution.gate, "new-only");
    assert.equal(report.attribution.dead_code_introduced, 0);
    assert.ok(report.attribution.dead_code_inherited > 0);
    assert.ok(report.dead_code.unused_exports.some((finding) => finding.export_name === "legacyUnused" && finding.introduced === false));
    assert.ok(!report.dead_code.unresolved_imports.some((finding) => finding.specifier === "@selected/value"));
    assert.equal(report.base_snapshot_skipped, false, "The comparison must retain a real base snapshot.");
    if (semantic) {
      assert.equal(report.gate_outcomes["type-aware-require"].status, "pass", "The strict semantic gate must pass without relaxing completeness.");
    }
  }

  put({ path: "src/shared.ts", source: `${readFileSync(join(root, "src/shared.ts"), "utf8")}export const introducedUnused = 3;\n` });
  const introduced = probe({ name: "strict-new-finding", baseTsconfig: "tsconfig.json", semantic: true });
  assert.equal(introduced.status, 1, introduced.stderr);
  const report = JSON.parse(introduced.stdout);
  assert.equal(report.verdict, "fail");
  assert.ok(report.dead_code.unused_exports.some((finding) => finding.export_name === "legacyUnused" && finding.introduced === false));
  assert.ok(report.dead_code.unused_exports.some((finding) => finding.export_name === "introducedUnused" && finding.introduced === true));
  assert.ok(report.attribution.dead_code_introduced > 0);
  assert.equal(report.gate_outcomes["type-aware-require"].status, "pass");

  const incomplete = probe({ name: "strict-missing-semantic-program", baseTsconfig: "tsconfig.json", semantic: true, semanticProject: "missing-semantic.json" });
  assert.notEqual(incomplete.status, 0, "A missing semantic program cannot satisfy complete mode.");
  const incompleteReport = JSON.parse(incomplete.stdout);
  assert.equal(incompleteReport.gate_outcomes["type-aware-require"].status, "fail");

  for (const baseTsconfig of ["missing.json", "../outside.json", join(root, "tsconfig.json"), "outside-program.json"]) {
    const invalid = probe({ name: `invalid-base-${baseTsconfig}`, baseTsconfig, semantic: true });
    assert.equal(invalid.status, 2, "Invalid historical programs must not use head source or automatic discovery.");
    assert.match(invalid.stdout + invalid.stderr, /baseTsconfig/u);
  }
  }
} finally {
  rmSync(directory, { recursive: true, force: true });
}

function put({ path, source }) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, source);
}

function git(args) {
  const result = spawnSync("git", args, { cwd: root, encoding: "utf8", timeout: 5_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 0, result.stderr);
}

function probe({ name, baseTsconfig, semantic = false, semanticProject = selected }) {
  writeFileSync(configPath, JSON.stringify({
    resolve: { tsconfig: selected },
    audit: { ...(baseTsconfig === undefined ? {} : { baseTsconfig }), gate: "new-only" },
  }));
  const args = ["audit", "--root", root, "--config", configPath, "--base", "main", "--format", "json", "--quiet", "--performance", "--only", "dead-code", "--no-cache", "--threads", "1", ...(semantic ? ["--type-aware", "--type-aware-project", semanticProject, "--type-aware-require", "complete"] : ["--no-type-aware"])];
  const start = Date.now();
  const result = spawnSync(binary, args, { cwd: root, encoding: "utf8", timeout: NATIVE_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES });
  process.stdout.write(`${JSON.stringify({ name, command: [binary, ...args], status: result.status, durationMs: Date.now() - start, stdout: result.stdout, stderr: result.stderr })}\n`);
  assert.ifError(result.error);
  return result;
}
