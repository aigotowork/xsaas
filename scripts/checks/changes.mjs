import { execFileSync } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import path from "node:path";

/** Read staged, unstaged, deleted and untracked paths, or an explicit agent-owned selection. */
export function changedFiles({ root, base = "HEAD", files = [] }) {
  const git = (args) => execFileSync("git", ["-C", root, ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] });
  const revision = git(["rev-parse", "--verify", "--end-of-options", `${base}^{commit}`]).trim();
  const paths = files.length ? files : [
    ...git(["diff", "--name-only", "--no-renames", "-z", revision, "--"]).split("\0"),
    ...git(["ls-files", "--others", "--exclude-standard", "-z"]).split("\0"),
  ].filter(Boolean);
  const selected = paths.map((filename) => {
    const absolute = path.resolve(root, filename);
    const relative = path.relative(root, absolute).replaceAll(path.sep, "/");
    if (!relative || relative === ".." || relative.startsWith("../") || path.isAbsolute(relative) || relative === ".git" || relative.startsWith(".git/")) {
      throw new Error("Select a file inside the working tree: " + filename);
    }
    const exists = existsSync(absolute);
    if (exists && !statSync(absolute).isFile()) {
      throw new Error("Expected a file, not a directory: " + filename);
    }
    return { path: relative, exists };
  });
  return { base: revision, selection: files.length ? "explicit" : "git", files: [...new Map(selected.map((file) => [file.path, file])).values()].sort((left, right) => left.path.localeCompare(right.path)) };
}
