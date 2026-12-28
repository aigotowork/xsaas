import { mkdtemp, mkdir, realpath, rm } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { isIsolatedSandboxProjectRoot } from "./paths.mjs";

const directories = [];
afterEach(async () => {
  await Promise.all(directories.splice(0).map((path) => rm(path, { recursive: true, force: true })));
});

test.each(["/tmp", tmpdir()])("accepts an external clean project under %s", async (parent) => {
  const projectRoot = await mkdtemp(join(parent, "p2-isolation-"));
  directories.push(projectRoot);
  expect(await isIsolatedSandboxProjectRoot({ projectRoot, sourceRoot: process.cwd() })).toBe(true);
});

test("canonical source boundaries reject both descendants and ancestors", async () => {
  const parent = await mkdtemp(join("/tmp", "p2-source-boundary-"));
  directories.push(parent);
  const child = join(parent, "child");
  await mkdir(child);
  for (const pair of [{ projectRoot: parent, sourceRoot: parent }, { projectRoot: child, sourceRoot: parent },
    { projectRoot: parent, sourceRoot: child }]) {
    expect(await isIsolatedSandboxProjectRoot(pair)).toBe(false);
  }
});

test("refuses an existing project outside temporary roots", async () => {
  const projectRoot = await realpath(homedir());
  expect(await isIsolatedSandboxProjectRoot({ projectRoot, sourceRoot: process.cwd() })).toBe(false);
});
