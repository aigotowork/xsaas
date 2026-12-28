import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { copyFileSync, mkdirSync, mkdtempSync, realpathSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, isAbsolute, join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";

const COMMAND_TIMEOUT_MS = 30_000;
const MAX_OUTPUT_BYTES = 8 * 1024 * 1024;
const project = realpathSync(fileURLToPath(new URL("../../", import.meta.url)));
const [binary, ...inputs] = process.argv.slice(2);
assert.ok(binary && isAbsolute(binary), "Pass an absolute installed Fallow 3.39.0 binary, then exact source files.");
assert.ok(inputs.length > 0, "Pass explicit files; directories and globs are not supported.");
const files = [...new Set(inputs.map((input) => {
  const source = realpathSync(join(project, input));
  const path = relative(project, source);
  assert.ok(path && path !== ".." && !path.startsWith(`..${sep}`) && !isAbsolute(path), "Source must be inside the project.");
  assert.ok(statSync(source).isFile() && /\.[cm]?[jt]sx?$/.test(path), `Expected a source file: ${input}`);
  return path;
}))];
const root = mkdtempSync(join(tmpdir(), "fallow-health-files-"));
try {
  // Preserve complete-file lexical context and config; dependency/coverage graphs stay out of scope.
  for (const path of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    copyFileSync(join(project, path), join(root, path));
  }
  copyFileSync(join(project, ".fallowrc.jsonc"), join(root, ".fallowrc.jsonc"));
  writeFileSync(join(root, "package.json"), JSON.stringify({ private: true, type: "module" }));
  const args = ["health", "--complexity", "--complexity-breakdown", "--root", root, "--config", join(root, ".fallowrc.jsonc"), "--format", "json", "--no-cache", "--threads", "1", "--no-type-aware", "--no-production"];
  const result = spawnSync(binary, args, {
    cwd: root, encoding: "utf8", timeout: COMMAND_TIMEOUT_MS, maxBuffer: MAX_OUTPUT_BYTES,
    env: { ...process.env, RAYON_NUM_THREADS: "1", FALLOW_TYPE_AWARE: "false", FALLOW_TELEMETRY_DISABLED: "1" },
  });
  process.stdout.write(result.stdout ?? "");
  process.stderr.write(result.stderr ?? "");
  assert.ifError(result.error);
  assert.ok([0, 1].includes(result.status), "Native analysis failed; inspect stderr.");
  const report = JSON.parse(result.stdout);
  assert.equal(report.version, "3.39.0", "Revalidate native semantics before upgrading the binary.");
  assert.equal(report.summary.files_analyzed, files.length, "Some selected files were ignored or not parsed.");
  assert.ok(report.summary.functions_analyzed > 0, "No functions were analyzed.");
  assert.ok(!(report.workspace_diagnostics ?? []).some((item) => ["source-parse-degraded", "source-nesting-too-deep", "source-read-failure"].includes(item.kind)), "Source analysis is incomplete.");
  const structural = report.findings.filter((finding) => finding.exceeded !== "crap");
  process.stderr.write(`${JSON.stringify({ files, native_exit: result.status, structural_findings: structural.map(({ path, name, line, exceeded, cyclomatic, cognitive }) => ({ path, name, line, exceeded, cyclomatic, cognitive })), limit: "Isolated complete files: lexical metrics only; estimated CRAP, imports, coverage and project reachability are not equivalent to the repository audit." })}\n`);
  // Standalone health can fail on estimated CRAP alone; retain that native status unchanged.
  process.exitCode = result.status;
} finally {
  rmSync(root, { recursive: true, force: true });
  process.stderr.write(`Removed isolated native root ${root}\n`);
}
