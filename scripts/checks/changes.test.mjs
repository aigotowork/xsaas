import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, renameSync, rmSync, unlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterEach, expect, test } from "vitest";
import { changedFiles } from "./changes.mjs";

const roots = [];
afterEach(() => {
  for (const root of roots.splice(0)) {
    rmSync(root, { recursive: true, force: true });
  }
});

test("Git selection retains staged, unstaged, untracked, deleted and both renamed paths with NUL-safe names", () => {
  const root = fixture();
  put({ root, file: "staged.ts", content: "changed" });
  git({ root, args: ["add", "staged.ts"] });
  put({ root, file: "unstaged.ts", content: "changed" });
  put({ root, file: "new file\nwith newline.ts", content: "new" });
  put({ root, file: "ignored.ts", content: "ignored" });
  unlinkSync(join(root, "deleted.ts"));
  renameSync(join(root, "before.ts"), join(root, "after.ts"));
  git({ root, args: ["add", "before.ts", "after.ts"] });
  const result = changedFiles({ root });
  expect(result.selection).toBe("git");
  expect(result.base).toMatch(/^[a-f0-9]{40,64}$/);
  expect(result.files).toEqual(expect.arrayContaining([
    { path: "staged.ts", exists: true }, { path: "unstaged.ts", exists: true },
    { path: "new file\nwith newline.ts", exists: true }, { path: "deleted.ts", exists: false },
    { path: "before.ts", exists: false }, { path: "after.ts", exists: true },
  ]));
  expect(result.files).toHaveLength(6);
});

test("an explicit selection excludes other agents' changes and deduplicates paths", () => {
  const root = fixture();
  put({ root, file: "unrelated.ts", content: "other agent" });
  const result = changedFiles({ root, files: ["./staged.ts", "staged.ts", "deleted.ts"] });
  expect(result.selection).toBe("explicit");
  expect(result.files.map((file) => file.path)).toEqual(["deleted.ts", "staged.ts"]);
});

test("an explicit base includes committed changes and rejects invalid refs and paths", () => {
  const root = fixture();
  const base = git({ root, args: ["rev-parse", "HEAD"] }).trim();
  put({ root, file: "committed.ts", content: "new" });
  commit(root);
  expect(changedFiles({ root }).files).toEqual([]);
  expect(changedFiles({ root, base }).files).toEqual([{ path: "committed.ts", exists: true }]);
  expect(() => changedFiles({ root, base: "missing-ref" })).toThrow();
  for (const file of ["../outside.ts", ".git/config", "directory", "."]) {
    expect(() => changedFiles({ root, files: [file] })).toThrow();
  }
});

function fixture() {
  const root = mkdtempSync(join(tmpdir(), "check-changes-"));
  roots.push(root);
  git({ root, args: ["init", "--quiet"] });
  for (const file of ["staged.ts", "unstaged.ts", "deleted.ts", "before.ts"]) {
    put({ root, file, content: file });
  }
  put({ root, file: ".gitignore", content: "ignored.ts\n" });
  mkdirSync(join(root, "directory"));
  commit(root);
  return root;
}

function put({ root, file, content }) {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), content);
}

function git({ root, args }) {
  return execFileSync("git", ["-C", root, ...args], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

function commit(root) {
  git({ root, args: ["add", "."] });
  git({ root, args: ["-c", "user.name=Fixture", "-c", "user.email=fixture@example.test", "-c", "commit.gpgsign=false", "commit", "--quiet", "-m", "fixture"] });
}
