// Mechanizes the closure walk that `docs/runtime/worker-hot-path-and-bundle-size.md` describes by hand:
// from an entry the Worker evaluates on every cold isolate, which source modules does it reach by
// *static* import? `import()` is skipped — that is the whole point of moving a cost behind one.
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, relative, resolve } from "node:path";
import { resolveApplicationContext, resolveSourceSpecifier, type ApplicationContext } from "../application/context.mjs";

// `import type` / `export type` are erased before the bundler ever sees them, so they are not edges.
// A lazy `[^;]*?` middle keeps one statement from swallowing the next.
const FROM_IMPORT = /^[ \t]*(?:import|export)[ \t]+(type[ \t]+)?[^;]*?\bfrom[ \t]*["']([^"']+)["']/gm;
const SIDE_EFFECT_IMPORT = /^[ \t]*import[ \t]*["']([^"']+)["']/gm;

const SOURCE_PROJECTION = "@xsaas/";
const SOURCE_EXTENSIONS = [".ts", ".tsx", ".js", ".jsx", ".mjs", ".json"];

export interface ImportClosure {
  /** Repo-relative paths of every source module evaluated at startup, including the entry. */
  modules: ReadonlySet<string>;
  /** Bare specifiers the closure reaches — packages, `next/*`, `virtual:*`, `cloudflare:*`. */
  packages: ReadonlySet<string>;
}

export function collectStaticImportClosure({
  entries,
  repoRoot,
  application,
}: {
  entries: readonly string[];
  repoRoot: string;
  application?: ApplicationContext;
}): ImportClosure {
  const modules = new Set<string>();
  const packages = new Set<string>();
  const queue = entries.map((entry) => resolve(repoRoot, entry));

  while (queue.length > 0) {
    const file = queue.pop() as string;
    const relativePath = relative(repoRoot, file);
    if (modules.has(relativePath)) {
      continue;
    }
    modules.add(relativePath);

    if (file.endsWith(".json")) {
      continue;
    }

    for (const specifier of readStaticSpecifiers(file)) {
      if (!specifier.startsWith(".") && !specifier.startsWith(SOURCE_PROJECTION)) {
        packages.add(specifier);
        continue;
      }

      const resolved = resolveSpecifier({ file, repoRoot, specifier, application });
      if (resolved === null) {
        throw new Error(`Unresolvable static import "${specifier}" from ${relativePath}`);
      }

      queue.push(resolved);
    }
  }

  return { modules, packages };
}

function readStaticSpecifiers(file: string): string[] {
  const source = readFileSync(file, "utf8");
  const specifiers: string[] = [];

  for (const match of source.matchAll(FROM_IMPORT)) {
    if (match[1] === undefined) {
      specifiers.push(match[2]);
    }
  }

  for (const match of source.matchAll(SIDE_EFFECT_IMPORT)) {
    specifiers.push(match[1]);
  }

  return specifiers;
}

function resolveSpecifier({
  file,
  repoRoot,
  specifier,
  application,
}: {
  file: string;
  repoRoot: string;
  specifier: string;
  application?: ApplicationContext;
}): string | null {
  const base = specifier.startsWith(SOURCE_PROJECTION)
    ? resolveSourceSpecifier({ specifier, context: application ?? resolveApplicationContext({ root: repoRoot }) })
    : resolve(dirname(file), specifier);
  if (!base) {
    return null;
  }

  const candidates = [
    ...(isFile(base) ? [base] : []),
    ...SOURCE_EXTENSIONS.map((extension) => `${base}${extension}`),
    ...SOURCE_EXTENSIONS.map((extension) => `${base}/index${extension}`),
  ];

  return candidates.find(isFile) ?? null;
}

function isFile(path: string): boolean {
  return existsSync(path) && statSync(path).isFile();
}
