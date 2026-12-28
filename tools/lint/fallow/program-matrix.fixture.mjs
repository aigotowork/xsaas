import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

const TIMEOUT_MS = 60_000;
const MAX_BYTES = 16 * 1024 * 1024;
const [binary, matrixBinary] = process.argv.slice(2);
assert.ok(binary && matrixBinary && isAbsolute(binary) && isAbsolute(matrixBinary));
const work = mkdtempSync(join(tmpdir(), "fallow-program-matrix-"));
const root = join(work, "repository");
const programs = ["apps/a/tsconfig.json", "apps/b/tsconfig.json"];
const policy = { entry: ["apps/*/main.ts"], audit: { health: false, dupes: false, gate: "new-only" }, rules: { "unused-files": "error", "unused-exports": "error", "unresolved-imports": "error", "duplicate-exports": "error" } };
const value = "export const a = 1; export const b = 2; export const inheritedDead = 3;\n";

try {
  put({ path: "package.json", source: '{"private":true,"type":"module"}' });
  put({ path: "tsconfig.json", source: JSON.stringify({ files: [], references: programs.map((path) => ({ path })) }) });
  put({ path: ".fallowrc.json", source: JSON.stringify(policy) });
  for (const id of ["a", "b"]) {
    put({ path: `apps/${id}/tsconfig.json`, source: JSON.stringify({ compilerOptions: { strict: true, module: "esnext", moduleResolution: "bundler", target: "esnext", paths: { "@app/*": ["./*"], "@switch/left": [id === "a" ? "../../shared/right.ts" : "./leaf.ts"], "@switch/right": [id === "a" ? "./leaf.ts" : "../../shared/left.ts"] } }, include: ["./**/*.ts", "../../shared/**/*.ts"] }) });
    put({ path: `apps/${id}/main.ts`, source: `import { ${id} } from '../../shared/value'; import { only } from '../../shared/only-${id}'; import { left } from '../../shared/left'; import { right } from '../../shared/right'; import { createContext as one } from '../../shared/context-one'; import * as two from '../../shared/context-two'; console.log(${id}, only, left, right, one(), two.createContext());\n` });
    put({ path: `apps/${id}/private.ts`, source: `export const private${id} = 1;\n` });
    put({ path: `apps/${id}/leaf.ts`, source: "export const step = 1;\n" });
    put({ path: `shared/only-${id}.ts`, source: `export const only = '${id}';\n` });
  }
  put({ path: "shared/value.ts", source: value });
  put({ path: "shared/context-one.ts", source: "export function createContext() { return 1; }\n" });
  put({ path: "shared/context-two.ts", source: "export function createContext() { return 2; }\n" });
  put({ path: "shared/left.ts", source: "import { step } from '@switch/left'; export const left = 1; export { left as step }; console.log(step);\n" });
  put({ path: "shared/right.ts", source: "import { step } from '@switch/right'; export const right = 2; export { right as step }; console.log(step);\n" });
  put({ path: "shared/dead.ts", source: "export const neverUsed = 0;\n" });
  // This file is unreachable in B. Its absent export finding cannot credit use.
  put({ path: "shared/only-a.ts", source: "export const only = 'a'; export const deadInReachableA = 0;\n" });
  git(["init", "-b", "main"]);
  git(["add", "."]);
  git(["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "two programs"]);

  for (const program of programs) {
    const id = program.split("/")[1];
    const foreign = id === "a" ? "b" : "a";
    const report = selected({ program });
    assert.ok(report.unused_files.some((finding) => finding.path === `apps/${id}/private.ts`));
    assert.ok(!JSON.stringify(report).includes(`apps/${foreign}/`), "Foreign application findings and roots must be absent from this graph.");
    assert.equal(report.duplicate_exports.length, 0, "Aliased and namespace imports keep factories in separate ESM namespaces.");
    assert.equal(report.circular_dependencies.length, 0, "Each contextual graph is acyclic.");
  }
  const inherited = matrix({ name: "matrix-inherited", semantic: true });
  assert.equal(inherited.status, 0, inherited.stderr);
  const inheritedReport = JSON.parse(inherited.stdout);
  assert.equal(inheritedReport.attribution.dead_code_introduced, 0);
  assert.equal(inheritedReport.dead_code.circular_dependencies.length, 0, "Edges from different programs must not manufacture a cycle.");
  assert.ok(!inheritedReport.dead_code.unused_files.some((finding) => /shared\/only-[ab]\.ts/u.test(finding.path)), "Either applicable consumer preserves shared code.");
  assert.ok(inheritedReport.dead_code.unused_files.some((finding) => finding.path === "shared/dead.ts"));
  assert.ok(inheritedReport.dead_code.unused_exports.some((finding) => finding.export_name === "deadInReachableA"));
  assert.ok(!inheritedReport.dead_code.unused_exports.some((finding) => ["a", "b"].includes(finding.export_name)));
  assert.equal(inheritedReport.program_runs.length, 4);
  for (const run of inheritedReport.program_runs) {
    assert.equal(run.raw._meta.type_aware.identity.completeness, "complete");
    assert.deepEqual(run.raw._meta.type_aware.selected_tsconfigs, [run.program]);
  }

  put({ path: "shared/value.ts", source: `${value}export const newDead = 4;\n` });
  const introduced = matrix({ name: "matrix-introduced", semantic: true });
  assert.equal(introduced.status, 1);
  assert.ok(JSON.parse(introduced.stdout).dead_code.unused_exports.some((finding) => finding.export_name === "newDead" && finding.introduced === true));

  put({ path: "shared/problem.ts", source: "import { missing } from '@app/only-b'; console.log(missing);\n" });
  put({ path: "apps/b/only-b.ts", source: "export const missing = 1;\n" });
  const problemPolicy = { ...policy, entry: [...policy.entry, "shared/problem.ts"] };
  const missing = matrix({ name: "one-program-missing-target", policy: problemPolicy });
  assert.equal(missing.status, 1);
  assert.ok(JSON.parse(missing.stdout).dead_code.unresolved_imports.some((finding) => finding.specifier === "@app/only-b"), "Valid B resolution cannot cancel reachable A failure.");
  const unresolved = matrix({ name: "one-program-unresolved-with-complete-queries", policy: problemPolicy, semantic: true });
  assert.equal(unresolved.status, 1);
  const unresolvedReport = JSON.parse(unresolved.stdout);
  assert.equal(unresolvedReport.verdict, "fail");
  assert.equal(unresolvedReport.program_runs.length, 4);
  for (const run of unresolvedReport.program_runs) {
    const meta = run.raw._meta.type_aware;
    assert.equal(meta.identity.completeness, "complete");
    assert.deepEqual(meta.selected_tsconfigs, [run.program]);
    assert.ok(meta.projects.every((project) => project.blocking_diagnostic_count === 0));
    assert.ok(meta.queries.length > 0 && meta.queries.every((query) => query.status === "complete"));
  }
  const headA = unresolvedReport.program_runs.find((run) => run.snapshot === "head" && run.program === programs[0]);
  const headB = unresolvedReport.program_runs.find((run) => run.snapshot === "head" && run.program === programs[1]);
  assert.ok(headA.raw.unresolved_imports.some((finding) => finding.specifier === "@app/only-b"));
  assert.ok(!headB.raw.unresolved_imports.some((finding) => finding.specifier === "@app/only-b"));
  assert.ok(unresolvedReport.dead_code.unresolved_imports.some((finding) => finding.specifier === "@app/only-b" && finding.introduced === true), "Complete symbol queries do not cancel a native missing import.");

  // TS7 removed baseUrl. Only A receives this deliberate blocking option;
  // configured input discovery refuses A before graph or semantic credit.
  const validA = readFileSync(join(root, programs[0]), "utf8");
  const invalidA = JSON.parse(validA);
  invalidA.compilerOptions.baseUrl = "./";
  try {
    put({ path: programs[0], source: JSON.stringify(invalidA) });
    const completeB = selectedAudit({ program: programs[1], entry: problemPolicy.entry });
    assert.equal(completeB.gate_outcomes["type-aware-require"].status, "pass");
    assert.equal(completeB._meta.type_aware.identity.completeness, "complete");
    assert.deepEqual(completeB._meta.type_aware.selected_tsconfigs, [programs[1]]);
    assert.ok(completeB._meta.type_aware.projects.every((project) => project.blocking_diagnostic_count === 0));
    for (const semantic of [false, true]) {
      const blockedA = selectedAudit({ program: programs[0], entry: problemPolicy.entry, expectedStatus: 2, semantic });
      assert.equal(blockedA.error, true);
      assert.equal(blockedA.exit_code, 2);
      assert.equal(blockedA.code, "FALLOW_PROGRAM_INPUTS_FAILED");
      assert.equal(blockedA.context, "analysis.programs");
      assert.match(blockedA.message, /Configured program apps\/a\/tsconfig.json is unavailable: blocking-diagnostics.*[1-9][0-9]* blocking diagnostics/u);
      assert.doesNotMatch(blockedA.message, /timed out|after one restart/u);
      assert.ok(!Object.hasOwn(blockedA, "verdict") && !Object.hasOwn(blockedA, "gate_outcomes"), "Invalid configured inputs are refused before graph/semantic credit.");
    }
    for (const headPrograms of [programs, programs.toReversed()]) {
      for (const semantic of [false, true]) {
        const incomplete = matrix({ name: `one-program-input-failure-${semantic}-${headPrograms[0]}`, policy: problemPolicy, semantic, headPrograms });
        assert.equal(incomplete.status, 2, "A blocked program cannot receive Complete credit from another program in either order.");
        const error = JSON.parse(incomplete.stdout);
        assert.equal(error.code, "FALLOW_PROGRAM_INPUTS_FAILED");
        assert.equal(error.context, "analysis.programs");
        assert.match(error.error, /Configured program apps\/a\/tsconfig.json is unavailable: blocking-diagnostics.*[1-9][0-9]* blocking diagnostics/u);
        assert.doesNotMatch(error.error, /timed out|after one restart/u);
        assert.ok(!Object.hasOwn(error, "verdict") && !Object.hasOwn(error, "program_runs"), "A fatal input discovery failure has no audit verdict or graph credit.");
      }
    }
  } finally {
    put({ path: programs[0], source: validA });
  }

  put({ path: "apps/a/cross.ts", source: "import { missing } from '../b/only-b'; console.log(missing);\n" });
  const crossing = selected({ program: programs[0], entry: [...policy.entry, "apps/a/cross.ts"] });
  const crossImport = crossing.unresolved_imports.find((finding) => finding.path === "apps/a/cross.ts" && finding.specifier === "../b/only-b");
  assert.ok(crossImport, "A foreign namespace must be rejected with the actual import specifier.");
  assert.equal(crossImport.effective_severity, "error");
  assert.ok(crossImport.finding_id.startsWith("dc1:unresolved-import:"));
  assert.ok(crossImport.actions.some((action) => action.type === "add-to-config" && action.config_key === "ignoreUnresolvedImports" && action.value === "../b/only-b"), "Native repair suggestions must retain the source import identity.");

  put({ path: "shared/right.ts", source: "import { left } from './left'; export const right = left; export { right as step };\n" });
  const cycle = matrix({ name: "real-cycle-in-a" });
  assert.equal(cycle.status, 1);
  assert.ok(JSON.parse(cycle.stdout).dead_code.circular_dependencies.length > 0);

  put({ path: "shared/ambiguous.ts", source: "export * from './context-one'; export * from './context-two';\n" });
  const ambiguous = selected({ program: programs[0], entry: [...policy.entry, "shared/ambiguous.ts"] });
  assert.ok(ambiguous.duplicate_exports.some((finding) => finding.export_name === "createContext"), "Two origins of one effective re-export binding remain an error.");

  const outside = join(work, "outside.json");
  writeFileSync(outside, "{}");
  symlinkSync(outside, join(root, "outside-program.json"));
  for (const invalid of [[programs[0]], [...programs, "missing.json"], [programs[0], "../outside.json"], [programs[0], "outside-program.json"]]) {
    assert.equal(matrix({ name: "invalid-matrix", headPrograms: invalid }).status, 2);
  }
  assert.equal(matrix({ name: "invalid-historical-matrix", basePrograms: ["missing.json"] }).status, 2);
  legacyMatrix();
  process.stdout.write("Native selected namespace and repository program matrix controls passed.\n");
} finally {
  rmSync(work, { recursive: true, force: true });
}

function selected({ program, entry = policy.entry }) {
  const config = join(work, "selected.json");
  writeFileSync(config, JSON.stringify({ ...policy, entry, resolve: { tsconfig: program, programs } }));
  const result = run({ name: `selected-${program}`, command: binary, args: ["dead-code", "--root", root, "--config", config, "--format", "json", "--no-cache", "--no-type-aware", "--threads", "1"] });
  assert.ok([0, 1].includes(result.status), result.stderr);
  return JSON.parse(result.stdout);
}

function selectedAudit({ program, entry, expectedStatus, semantic = true }) {
  const config = join(work, "selected-audit.json");
  writeFileSync(config, JSON.stringify({ ...policy, entry, resolve: { tsconfig: program, programs } }));
  const refinement = semantic ? ["--type-aware", "--type-aware-project", program, "--type-aware-require", "complete"] : ["--no-type-aware"];
  const result = run({ name: `selected-audit-${semantic}-${program}`, command: binary, args: ["audit", "--root", root, "--config", config, "--base", "main", "--format", "json", "--quiet", "--performance", "--only", "dead-code", "--no-cache", "--threads", "1", ...refinement] });
  if (expectedStatus === undefined) {
    assert.ok([0, 1].includes(result.status), result.stderr);
  } else {
    assert.equal(result.status, expectedStatus, result.stdout + result.stderr);
  }
  return JSON.parse(result.stdout);
}

function matrix({ name, semantic = false, policy: selectedPolicy = policy, headPrograms = programs, basePrograms = programs }) {
  put({ path: ".fallowrc.json", source: JSON.stringify(selectedPolicy) });
  const request = join(work, "matrix.json");
  writeFileSync(request, JSON.stringify({ root, config: join(root, ".fallowrc.json"), base: "main", layout: { headPrograms, basePrograms }, typeAware: semantic }));
  return run({ name, command: matrixBinary, args: [request] });
}

function run({ name, command, args }) {
  const started = Date.now();
  const result = spawnSync(command, args, { cwd: root, encoding: "utf8", timeout: TIMEOUT_MS, maxBuffer: MAX_BYTES, env: { ...process.env, FALLOW_TELEMETRY_DISABLED: "1" } });
  process.stdout.write(`${JSON.stringify({ name, command, args, status: result.status, durationMs: Date.now() - started, stdout: result.stdout, stderr: result.stderr })}\n`);
  assert.ifError(result.error);
  return result;
}

function git(args) {
  const result = run({ name: "fixture-git", command: "git", args });
  assert.equal(result.status, 0, result.stderr);
}

function put({ path, source }) {
  const target = join(root, path);
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, source);
}

function legacyMatrix() {
  const legacy = join(work, "legacy");
  function write({ path, source }) {
    const target = join(legacy, path);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, source);
  }
  const oldProgram = { compilerOptions: { strict: true, module: "esnext", moduleResolution: "bundler", target: "esnext", paths: { "@app/value": ["./src/value.ts"] } }, include: ["src/**/*.ts"] };
  const shared = "import { value } from '@app/value'; export const used = value; export const legacyDead = 0;\n";
  write({ path: "package.json", source: '{"private":true,"type":"module","main":"src/main.ts"}' });
  write({ path: "tsconfig.json", source: JSON.stringify(oldProgram) });
  write({ path: "src/value.ts", source: "export const value = 1;\n" });
  write({ path: "src/main.ts", source: "import { used } from './shared'; console.log(used);\n" });
  write({ path: "src/shared.ts", source: shared });
  for (const args of [["init", "-b", "main"], ["add", "."], ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", "commit", "-m", "standalone base"]]) {
    assert.equal(run({ name: "legacy-git", command: "git", args: ["-C", legacy, ...args] }).status, 0);
  }
  unlinkSync(join(legacy, "src/value.ts"));
  write({ path: "tsconfig.json", source: JSON.stringify({ files: [], references: programs.map((path) => ({ path })) }) });
  for (const id of ["a", "b"]) {
    write({ path: `apps/${id}/tsconfig.json`, source: JSON.stringify({ compilerOptions: { ...oldProgram.compilerOptions, paths: { "@app/value": ["./value.ts"] } }, include: ["../../src/**/*.ts", "./value.ts"] }) });
    write({ path: `apps/${id}/value.ts`, source: `export const value = '${id}';\n` });
  }
  write({ path: "src/shared.ts", source: `// current programs have different actual targets\n${shared}` });
  write({ path: ".fallowrc.json", source: JSON.stringify({ ...policy, entry: ["src/main.ts"] }) });
  const request = join(work, "legacy-matrix.json");
  function analyze(basePrograms) {
    writeFileSync(request, JSON.stringify({ root: legacy, config: join(legacy, ".fallowrc.json"), base: "main", layout: { headPrograms: programs, basePrograms }, typeAware: true }));
    return run({ name: "legacy-program-matrix", command: matrixBinary, args: [request] });
  }
  assert.equal(analyze(programs).status, 2, "Head programs do not exist in the old snapshot.");
  const inherited = analyze(["tsconfig.json"]);
  assert.equal(inherited.status, 0, inherited.stderr);
  const report = JSON.parse(inherited.stdout);
  assert.ok(report.dead_code.unused_exports.some((finding) => finding.export_name === "legacyDead" && finding.introduced === false));
  assert.equal(report.program_runs.filter((run) => run.snapshot === "base").length, 1, "The old root is evaluated once, never borrowed from head or duplicated per new app.");
  assert.ok(report.program_runs.every((run) => run.raw._meta.type_aware.identity.completeness === "complete"));
  write({ path: "src/shared.ts", source: `${shared}export const newDead = 1;\n` });
  const introduced = analyze(["tsconfig.json"]);
  assert.equal(introduced.status, 1);
  assert.ok(JSON.parse(introduced.stdout).dead_code.unused_exports.some((finding) => finding.export_name === "newDead" && finding.introduced === true));
}
