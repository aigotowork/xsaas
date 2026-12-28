import { mkdtemp, mkdir, readFile, realpath, rm, symlink, writeFile } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { installSandboxRenewalFixture, loadSandboxRenewalFixture, cleanupSandboxRenewalFixture } from "./lifecycle.mjs";

const directories: string[] = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

test("accepts a clean /tmp project and reloads and cleans it under the same boundary", async () => {
  const input = await setup("/tmp");
  const installed = await installSandboxRenewalFixture(input);
  expect(installed.projectRoot).toBe(await realpath(input.projectRoot));
  expect(installed.sourceRoot).toBe(await realpath(input.sourceRoot));
  expect(await loadSandboxRenewalFixture(input)).toEqual(installed);
  await cleanupSandboxRenewalFixture(input);
  await expect(readFile(installed.authorityPath)).rejects.toMatchObject({ code: "ENOENT" });
});

test("refuses a project outside every temporary root before writing", async () => {
  const input = await setup();
  await expect(installSandboxRenewalFixture({ ...input, projectRoot: homedir() }))
    .rejects.toThrow("isolated_temporary_project_required");
  await expect(readFile(input.authorityPath)).rejects.toMatchObject({ code: "ENOENT" });
});

test("refuses the source project, its descendants and its ancestors before writing", async () => {
  const input = await setup();
  const child = join(input.projectRoot, "child");
  await mkdir(child);
  for (const pair of [{ projectRoot: input.projectRoot, sourceRoot: input.projectRoot },
    { projectRoot: child, sourceRoot: input.projectRoot }, { projectRoot: input.projectRoot, sourceRoot: child }]) {
    await expect(installSandboxRenewalFixture({ ...input, ...pair })).rejects.toThrow("isolated_temporary_project_required");
  }
  await expect(readFile(input.authorityPath)).rejects.toMatchObject({ code: "ENOENT" });
});

test("installs only generated local source and reloads the same private capability", async () => {
  const input = await setup();
  const original = await readFile(join(input.projectRoot, "wrangler.jsonc"), "utf8");
  const first = await installSandboxRenewalFixture(input);
  const again = await installSandboxRenewalFixture(input);
  expect(again).toEqual(first);
  const config = JSON.parse(await readFile(first.configPath, "utf8"));
  expect(config).toMatchObject({ main: first.wrapperPath, workers_dev: false, routes: [], vars: { ORIGINAL: "preserved" } });
  const source = await readFile(first.wrapperPath, "utf8");
  expect(source).toContain('import original from "./worker-entrypoint.ts"');
  expect(source).toContain(first.authority.capability);
  expect(await readFile(join(input.projectRoot, "wrangler.jsonc"), "utf8")).toBe(original);
  await expect(loadSandboxRenewalFixture({ ...input, runId: "other-run" })).rejects.toThrow("fixture_scope");
});

test("cleanup removes the owned capability, generated bundle/cache and entry while preserving evidence", async () => {
  const input = await setup();
  const installed = await installSandboxRenewalFixture(input);
  for (const name of ["../.build/host/server", ".wrangler/deploy", installed.cacheDir]) {
    const path = name.startsWith("/") ? name : join(input.projectRoot, name);
    await mkdir(path, { recursive: true });
    await writeFile(join(path, "generated.txt"), installed.authority.capability);
  }
  const evidence = join(input.projectRoot, "retained-evidence.json");
  await writeFile(evidence, "original-failure");
  await cleanupSandboxRenewalFixture(input);
  for (const path of [installed.wrapperPath, installed.configPath, installed.authorityPath, installed.cacheDir,
    join(input.projectRoot, "../.build/host/server/generated.txt"), join(input.projectRoot, ".wrangler/deploy/generated.txt")]) {
    await expect(readFile(path)).rejects.toMatchObject({ code: "ENOENT" });
  }
  expect(await readFile(evidence, "utf8")).toBe("original-failure");
});

test.each(["../.build/host", ".wrangler/deploy", "../.cache/e2e/build-fingerprint.json"])("refuses preexisting %s before any install", async (name) => {
  const input = await setup();
  const path = join(input.projectRoot, name);
  await mkdir(path, { recursive: true });
  await expect(installSandboxRenewalFixture(input)).rejects.toThrow("clean_isolated_build_required");
  await expect(readFile(input.authorityPath)).rejects.toMatchObject({ code: "ENOENT" });
});

test.each(["../.build", ".wrangler"])("refuses changed entry and leaves foreign %s symlinks intact", async (output) => {
  const input = await setup();
  const installed = await installSandboxRenewalFixture(input);
  await writeFile(installed.wrapperPath, "foreign-entry");
  await expect(cleanupSandboxRenewalFixture(input)).rejects.toThrow("wrapper_drift");
  expect((await readFile(installed.authorityPath, "utf8")).length).toBeGreaterThan(0);
  await writeFile(installed.wrapperPath, (await import("../overlay")).sandboxRenewalOverlaySource(installed.authority));
  const foreign = await mkdtemp(join(tmpdir(), "p2-foreign-"));
  directories.push(foreign);
  await writeFile(join(foreign, "retained.txt"), "foreign");
  await symlink(foreign, join(input.projectRoot, output));
  await expect(cleanupSandboxRenewalFixture(input)).rejects.toThrow("generated_output_symlink");
  expect(await readFile(join(foreign, "retained.txt"), "utf8")).toBe("foreign");
});

async function setup(parent = tmpdir()) {
  const repoRoot = await mkdtemp(join(parent, "p2-local-fixture-"));
  directories.push(repoRoot);
  const projectRoot = join(repoRoot, "apps/fixture/host");
  await mkdir(projectRoot, { recursive: true });
  await writeFile(join(repoRoot, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
  await writeFile(join(projectRoot, "wrangler.jsonc"), '{\n// Native Wrangler JSONC accepts trailing commas.\n"main":"./worker-entrypoint.ts","routes":[{"pattern":"example.invalid",},],"vars":{"ORIGINAL":"preserved",},\n}');
  await writeFile(join(projectRoot, "worker-entrypoint.ts"), "export default {};");
  return { projectRoot, sourceRoot: process.cwd(), authorityPath: join(projectRoot, "private-authority.json"), runId: "p2-local-unit", accountId: "acct_unit" };
}
