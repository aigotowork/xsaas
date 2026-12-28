import { execFile } from "node:child_process";
import { mkdir, mkdtemp, readFile, readdir, realpath, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, expect, test } from "vitest";

const execute = promisify(execFile);
const ENTRY = fileURLToPath(new URL("./profile-typecheck.mjs", import.meta.url));
const directories = [];
afterEach(async () => {
  for (const directory of directories.splice(0)) {
    await rm(directory, { recursive: true, force: true });
  }
});

test("official diagnostic compiler preserves real source errors and writes a usable trace", async () => {
  const root = await fixture();
  await writeFile(join(root, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, skipLibCheck: true, types: [] }, files: ["index.ts"] }));
  await writeFile(join(root, "index.ts"), "export const value: string = 42;\n");
  const result = await execute(process.execPath, [ENTRY, "--trace", "--project", join(root, "tsconfig.json")], { cwd: root, env: environment(root), timeout: 15_000 })
    .catch((error) => ({ code: error.code, stdout: error.stdout, stderr: error.stderr }));
  expect(result).toMatchObject({ code: 2, stdout: expect.stringContaining("TS2322") });
  const output = join(root, "apps/fixture/.cache/check-performance");
  const directory = join(output, (await readdir(output))[0]);
  const report = JSON.parse(await readFile(join(directory, "trace-summary.json"), "utf8"));
  const metadata = JSON.parse(await readFile(join(directory, "result.json"), "utf8"));
  expect(metadata).toMatchObject({ compiler: "typescript", mode: "diagnostic-trace", cache: "private-cold", status: "finished", exitCode: 2 });
  expect(metadata.application).toBe("fixture");
  expect(metadata.project).toBe(join(root, "tsconfig.json"));
  expect(metadata.steps).toHaveLength(2);
  expect(metadata.steps[0]).toMatchObject({ status: "finished", exitCode: 0 });
  expect(metadata.steps[0].args).toContain("i18n:check");
  expect(metadata.steps[1]).toMatchObject({ status: "finished", exitCode: 2 });
  expect(metadata.steps[1].args).toEqual(expect.arrayContaining(["--project", join(root, "tsconfig.json"), "--tsBuildInfoFile", join(directory, "cache.tsbuildinfo"), "--generateTrace", join(directory, "trace")]));
  expect(report).toMatchObject({ closed: true, truncatedTail: false });
  expect(report.events).toBeGreaterThan(0);
  expect(report.slowFiles).toEqual(expect.arrayContaining([expect.objectContaining({ path: join(root, "index.ts") })]));
}, 20_000);

test("native profiling forwards gate arguments and keeps failure instead of recording a pass", async () => {
  const root = await fixture();
  // This isolated fixture exercises orchestration failure, not a repository gate result.
  await mkdir(join(root, "bin"));
  await writeFile(join(root, "bin/tsrs"), '#!/usr/bin/env node\nconsole.log(JSON.stringify(process.argv.slice(2))); process.exitCode = 9;\n', { mode: 0o755 });
  await expect(execute(process.execPath, [ENTRY, "--force"], { cwd: root, env: environment(root), timeout: 10_000 }))
    .rejects.toMatchObject({ code: 9, stdout: expect.stringContaining('"--force"') });
  const output = join(root, "apps/fixture/.cache/check-performance");
  const directory = join(output, (await readdir(output))[0]);
  const metadata = JSON.parse(await readFile(join(directory, "result.json"), "utf8"));
  expect(metadata).toMatchObject({ mode: "native-gate", cache: "forced", exitCode: 9, application: "fixture", project: join(root, "apps/fixture/tsconfig.json") });
  expect(metadata.steps).toHaveLength(2);
  expect(metadata.steps[0]).toMatchObject({ status: "finished", exitCode: 0 });
  expect(metadata.steps[0].args).toContain("i18n:check");
  expect(metadata.steps[1]).toMatchObject({ command: "tsrs", status: "finished", exitCode: 9 });
  expect(metadata.steps[1].args).toEqual(expect.arrayContaining(["--build", "--noEmit", "--verbose", "--extendedDiagnostics", "--pretty", "false", "--force"]));
}, 15_000);

async function fixture() {
  const root = await realpath(await mkdtemp(join(tmpdir(), "profile-typecheck-fixture-")));
  directories.push(root);
  await mkdir(join(root, "apps/fixture"), { recursive: true });
  await mkdir(join(root, "packages/tooling/src/application"), { recursive: true });
  await writeFile(join(root, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
  await writeFile(join(root, "packages/tooling/src/application/command.mjs"), '// Isolated prerequisite; no repository translation acceptance is claimed.\n');
  return root;
}

function environment(root) {
  return { ...process.env, XSAAS_APP: "fixture", XSAAS_WORKSPACE_ROOT: root, PATH: join(root, "bin") + ":" + process.env.PATH };
}
