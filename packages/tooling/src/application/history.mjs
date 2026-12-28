import { execFile } from "node:child_process";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);

/** Relocation preserves historical product facts at their explicit previous Git path. */
export async function readApplicationHistory({ context, ref, currentPath, legacyPath }) {
  if (!ref || ref.startsWith("-") || /[\s:]/.test(ref)) {
    throw new Error("catalog_invalid_baseline_ref");
  }
  const options = { cwd: context.repoRoot, maxBuffer: 16 * 1024 * 1024 };
  await run("git", ["rev-parse", "--verify", `${ref}^{commit}`], options);
  const relative = path.relative(context.repoRoot, currentPath).split(path.sep).join("/");
  for (const candidate of [...new Set([relative, legacyPath].filter(Boolean))]) {
    if (candidate.startsWith("/") || candidate.split("/").includes("..") || candidate.startsWith("-")) {
      throw new Error("catalog_invalid_baseline_path");
    }
    const { stdout: found } = await run("git", ["ls-tree", "--name-only", ref, "--", candidate], options);
    if (found.trim()) {
      const { stdout: content } = await run("git", ["show", `${ref}:${candidate}`], options);
      return { path: candidate, content };
    }
  }
  return undefined;
}
