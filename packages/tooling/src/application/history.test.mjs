import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, expect, test } from "vitest";
import { readApplicationHistory } from "./history.mjs";

const directories = [];
afterEach(() => {
  for (const root of directories.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("migration retains a published baseline at its explicit former Git path", async () => {
  const context = repository();
  const currentPath = path.join(context.repoRoot, "apps/fixture/catalog/manifest.json");
  await expect(readApplicationHistory({ context, ref: "HEAD", currentPath, legacyPath: "src/catalog/manifest.json" }))
    .resolves.toEqual({ path: "src/catalog/manifest.json", content: '{"published":"retained"}' });
  await expect(readApplicationHistory({ context, ref: "HEAD", currentPath }))
    .resolves.toBeUndefined();
});

test("a current app baseline takes precedence over the former location", async () => {
  const context = repository();
  const currentPath = path.join(context.repoRoot, "apps/fixture/catalog/manifest.json");
  mkdirSync(path.dirname(currentPath), { recursive: true });
  writeFileSync(currentPath, '{"published":"current"}');
  git({ root: context.repoRoot, args: ["add", "."] });
  git({ root: context.repoRoot, args: ["commit", "-qm", "move application inputs"] });
  await expect(readApplicationHistory({ context, ref: "HEAD", currentPath, legacyPath: "src/catalog/manifest.json" }))
    .resolves.toEqual({ path: "apps/fixture/catalog/manifest.json", content: '{"published":"current"}' });
});

test("invalid refs and paths cannot turn Git errors into an empty baseline", async () => {
  const context = repository();
  const currentPath = path.join(context.repoRoot, "apps/fixture/catalog/manifest.json");
  for (const ref of ["--help", "HEAD:src/catalog", "not a ref"]) {
    await expect(readApplicationHistory({ context, ref, currentPath })).rejects.toThrow("invalid_baseline_ref");
  }
  await expect(readApplicationHistory({ context, ref: "unknown", currentPath })).rejects.toThrow();
  await expect(readApplicationHistory({ context, ref: "HEAD", currentPath: path.join(context.repoRoot, "../outside.json") }))
    .rejects.toThrow("invalid_baseline_path");
});

function repository() {
  const repoRoot = mkdtempSync(path.join(tmpdir(), "app-history-"));
  directories.push(repoRoot);
  git({ root: repoRoot, args: ["init", "-q"] });
  mkdirSync(path.join(repoRoot, "src/catalog"), { recursive: true });
  writeFileSync(path.join(repoRoot, "src/catalog/manifest.json"), '{"published":"retained"}');
  git({ root: repoRoot, args: ["add", "."] });
  git({ root: repoRoot, args: ["commit", "-qm", "publish original input"] });
  return { repoRoot };
}

function git({ root, args }) {
  return execFileSync("git", ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.invalid", "-c", "commit.gpgsign=false", ...args], {
    cwd: root, encoding: "utf8", env: { ...process.env, GIT_CONFIG_NOSYSTEM: "1" },
  });
}
