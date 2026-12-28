/** @aiPurpose Enumerate native workspace source without descending into dependency or build state. */
import fs from "node:fs";
import path from "node:path";

const ARTIFACT_DIRECTORIES = ["node_modules", "dist", ".build", ".cache", ".git", ".wrangler", ".vinext", ".next"];
const SOURCE_FILE = /\.(?:[cm]?[jt]s|[jt]sx)$/;
const DECLARATION_FILE = /\.d\.[cm]?ts$/;

/**
 * @aiPurpose Keep source-boundary scans independent of installed dependencies and generated declarations.
 * @aiUsage Pass absolute source files/directories and any additional directories outside the caller's runtime.
 * @aiBehavior Prune excluded directories before reading them and never follow symbolic links.
 */
export function sourceFiles({
  roots,
  excludeDirectories = [],
}: {
  roots: readonly string[];
  excludeDirectories?: readonly string[];
}): string[] {
  const excluded = new Set([...ARTIFACT_DIRECTORIES, ...excludeDirectories]);
  const files = new Set<string>();

  function visit(directory: string): void {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      const file = path.join(directory, entry.name);
      if (entry.isDirectory() && !excluded.has(entry.name)) {
        visit(file);
      } else if (entry.isFile() && isSourceFile(file)) {
        files.add(file);
      }
    }
  }

  for (const root of roots) {
    if (excluded.has(path.basename(root))) {
      continue;
    }
    const entry = fs.lstatSync(root);
    if (entry.isDirectory()) {
      visit(root);
    } else if (entry.isFile() && isSourceFile(root)) {
      files.add(root);
    }
  }
  return [...files].sort();
}

function isSourceFile(file: string): boolean {
  return SOURCE_FILE.test(file) && !DECLARATION_FILE.test(file);
}
