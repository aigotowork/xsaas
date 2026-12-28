import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

/** Find a shortest recorded path from a build entry to one exact module ID. */
export function explainImport({ modules, target }) {
  const graph = new Map(modules.map((module) => [module.id, module]));
  if (!graph.has(target)) {
    throw new Error(`Module not found: ${target}`);
  }
  const queue = [target];
  const visited = new Set(queue);
  const next = new Map();
  let unrooted;
  for (let index = 0; index < queue.length; index++) {
    const id = queue[index];
    const info = graph.get(id);
    if (info?.isEntry) {
      return { rooted: true, path: importPath({ id, next }) };
    }
    const parents = [
      ...(info?.importers ?? []).map((parent) => ({ id: parent, kind: "static" })),
      ...(info?.dynamicImporters ?? []).map((parent) => ({ id: parent, kind: "dynamic" })),
    ];
    if (!parents.length) {
      unrooted ??= id;
    }
    for (const parent of parents) {
      if (!visited.has(parent.id)) {
        visited.add(parent.id);
        next.set(parent.id, { id, kind: parent.kind });
        queue.push(parent.id);
      }
    }
  }
  return { rooted: false, path: importPath({ id: unrooted ?? target, next }) };
}

function importPath({ id, next }) {
  const path = [];
  let current = id;
  while (current) {
    const edge = next.get(current);
    path.push({ id: current, ...(edge ? { importKind: edge.kind } : {}) });
    current = edge?.id;
  }
  return path;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [file, target, ...extra] = process.argv.slice(2);
  if (!file || file === "--help" || !target || extra.length) {
    process.stdout.write("Usage: node tools/check-performance/imports.mjs MODULE_GRAPH MODULE_ID\nFind a shortest recorded import path; static/dynamic edges remain labeled. A unique ID fragment is accepted.\nSee tools/check-performance/README.md.\n");
    process.exitCode = file === "--help" ? 0 : 2;
  } else {
    const data = JSON.parse(await readFile(file, "utf8"));
    const modules = Array.isArray(data) ? data : data.modules;
    const matches = modules.filter((module) => module.id === target);
    const candidates = matches.length ? matches : modules.filter((module) => module.id.includes(target));
    if (candidates.length !== 1) {
      throw new Error(`Expected one module, found ${candidates.length}. Use an exact ID. Candidates: ${candidates.slice(0, 10).map((module) => module.id).join(", ")}`);
    }
    process.stdout.write(`${JSON.stringify(explainImport({ modules, target: candidates[0].id }), null, 2)}\n`);
  }
}
