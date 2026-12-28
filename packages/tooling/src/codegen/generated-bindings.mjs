import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const CONTEXT_SURFACES = ["public", "admin", "browser", "browser-rpc"];
const CONTEXT_LEAF = /^domain-\d+\.ts$/;
const GATEWAY_BINDINGS = [
  "http/ingress.ts", "http/public-router.ts", "http/admin-routes.ts",
  "composition/generated-public-context.ts", "composition/generated-admin-context.ts",
];

/** The direct browser mount has no machine routers or generic gateway dispatcher. */
export function generatesGatewayBindings({ httpComposition, publicDomains, adminDomains }) {
  if (httpComposition === "browser" && (Object.keys(publicDomains).length || Object.keys(adminDomains).length)) {
    throw new Error("Browser HTTP composition cannot select public or admin HTTP domains.");
  }
  return httpComposition !== "browser";
}

/** Reconcile only owned outputs, validating reserved leaves before any writes. */
export async function writeGeneratedBindings({ sources, generatedRoot, root, check, notice }) {
  const obsolete = await obsoleteBindings({ sources, generatedRoot, notice });
  const changed = [];
  for (const [target, source] of sources) {
    const previous = await readOptional(target);
    if (previous !== source) {
      if (check) {
        throw new Error(`Stale contract binding: ${path.relative(root, target)}; run pnpm generate:actions.`);
      }
      changed.push([target, source]);
    }
  }
  if (check && obsolete.length) {
    throw new Error(`Obsolete generated binding: ${path.relative(generatedRoot, obsolete[0])}; run pnpm generate:actions.`);
  }
  if (check) {
    return;
  }
  await mkdir(path.join(generatedRoot, "actions"), { recursive: true });
  for (const [target, source] of changed) {
    await mkdir(path.dirname(target), { recursive: true });
    await writeFile(target, source);
  }
  for (const target of obsolete) {
    await unlink(target);
  }
}

async function obsoleteBindings({ sources, generatedRoot, notice }) {
  const candidates = [];
  for (const directory of ["actions", "browser"]) {
    for (const entry of await directoryEntries(path.join(generatedRoot, directory))) {
      const target = path.join(generatedRoot, directory, entry.name);
      if (entry.name.endsWith(".ts")) {
        candidates.push(target);
      }
    }
  }
  for (const binding of GATEWAY_BINDINGS) {
    const target = path.join(generatedRoot, binding);
    if (sources.has(target)) {
      continue;
    }
    const previous = await readOptional(target);
    if (previous === null) {
      continue;
    }
    if (!previous.includes(notice)) {
      throw new Error(`Unexpected file at generated binding: ${binding}`);
    }
    candidates.push(target);
  }
  candidates.push(...await reservedContextBindings({ generatedRoot, notice }));
  return candidates.filter((target) => !sources.has(target));
}

async function reservedContextBindings({ generatedRoot, notice }) {
  const bindings = [];
  for (const surface of CONTEXT_SURFACES) {
    const directory = path.join(generatedRoot, "composition/contexts", surface);
    for (const entry of await directoryEntries(directory)) {
      const target = path.join(directory, entry.name);
      if (!entry.isFile() || !CONTEXT_LEAF.test(entry.name) || !(await readFile(target, "utf8")).includes(notice)) {
        throw new Error(`Unexpected file in generated context namespace: ${path.relative(generatedRoot, target)}`);
      }
      bindings.push(target);
    }
  }
  return bindings;
}

async function directoryEntries(directory) {
  const entries = await readdir(directory, { withFileTypes: true }).catch((error) => {
    if (error.code === "ENOENT") {
      return [];
    }
    throw error;
  });
  return entries.sort((left, right) => left.name < right.name ? -1 : Number(left.name > right.name));
}

function readOptional(target) {
  return readFile(target, "utf8").catch((error) => {
    if (error.code === "ENOENT") {
      return null;
    }
    throw error;
  });
}
