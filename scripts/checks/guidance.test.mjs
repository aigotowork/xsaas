import { execFile } from "node:child_process";
import { copyFile, mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { afterEach, expect, test } from "vitest";

const execute = promisify(execFile);
const SOURCE_ROOT = fileURLToPath(new URL("../../", import.meta.url));
const directories = [];

afterEach(async () => {
  for (const root of directories.splice(0)) {
    await rm(root, { recursive: true, force: true });
  }
});

test("a broken documentation link retains its destination and points to ownership principles", async () => {
  const root = await fixture(["scripts/checks/docs/check-links.mjs"]);
  await mkdir(join(root, "docs"));
  for (const name of ["README.md", "START-HERE.md", "AGENTS.md"]) {
    await writeFile(join(root, name), name === "README.md" ? "[source](missing.ts)\n" : "");
  }
  const result = await reject({ root, entry: "scripts/checks/docs/check-links.mjs" });
  expect(result.stderr).toContain("README.md:1: missing.ts");
  expect(result.stderr).toContain("docs/engineering-governance/readme-authoring.md");
  expect(result.stdout).toContain("1 missing destinations");
});

test("an invalid catalog fails without acceptance and points to translation review", async () => {
  const root = await fixture(["packages/tooling/src/application/context.mjs", ...["check", "catalogs", "generate", "review", "review-rules"].map((name) => "packages/tooling/src/i18n/" + name + ".mjs")]);
  const catalog = join(root, "apps/fixture/messages/en/invalid.json");
  await mkdir(dirname(catalog), { recursive: true });
  await writeFile(catalog, "{");
  const result = await reject({ root, entry: "packages/tooling/src/i18n/check.mjs" });
  expect(result.stderr).toContain("SyntaxError");
  expect(result.stderr).toContain("docs/i18n/translation-review.md");
  expect(result.stderr).toContain("never blanket-accept");
});

test("missing component metadata fails with the native reason and source-of-truth guide", async () => {
  const root = await fixture(["generate", "catalog"].map((name) => "tools/design-system/components/" + name + ".mjs"));
  await mkdir(join(root, "packages/ui/src/components"), { recursive: true });
  const result = await reject({ root, entry: "tools/design-system/components/generate.mjs", args: ["--check"] });
  expect(result.stderr).toContain("Missing directory responsibility");
  expect(result.stderr).toContain("tools/design-system/components/README.md");
  expect(result.stderr).toContain("do not edit generated AGENTS.md");
});

async function fixture(files) {
  const root = await mkdtemp(join(tmpdir(), "lint-guidance-"));
  directories.push(root);
  await mkdir(join(root, "apps/fixture"), { recursive: true });
  await mkdir(join(root, "packages"));
  await writeFile(join(root, "apps/fixture/package.json"), JSON.stringify({ xsaas: { id: "fixture" } }));
  await symlink(join(SOURCE_ROOT, "node_modules"), join(root, "node_modules"), "dir");
  for (const file of files) {
    await mkdir(dirname(join(root, file)), { recursive: true });
    await copyFile(join(SOURCE_ROOT, file), join(root, file));
  }
  return root;
}

async function reject({ root, entry, args = [] }) {
  const result = await execute(process.execPath, [join(root, entry), ...args], { cwd: root, env: { ...process.env, XSAAS_APP: "fixture", XSAAS_WORKSPACE_ROOT: root }, timeout: 10_000 })
    .then((output) => ({ ...output, code: 0 }))
    .catch((error) => error);
  expect(result.code).toBe(1);
  return result;
}
