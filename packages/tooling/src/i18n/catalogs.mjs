import { resolveApplicationContext } from "../application/context.mjs";
/** Read and write authored locale resources without a runtime aggregate. */
import { mkdir, readFile, readdir, unlink, writeFile } from "node:fs/promises";
import path from "node:path";

const REPOSITORY_ROOT = resolveApplicationContext().appRoot;
const SPLIT_NAMESPACES = new Set([
  "", "Client", "Client.Admin", "Client.Auth", "Client.Dashboard", "Client.Docs",
  "Client.Settings", "Client.Promotion", "Client.PublicSite", "PublicSite", "Emails",
]);
const EXTRACT_NAMESPACES = new Set([
  "Client.Admin.Billing.CommerceConsole", "Client.Admin.Billing.CatalogConsole",
  "Client.Admin.Billing.AssetsConsole", "Client.Admin.Billing.WorkbenchConsole",
  "Client.Admin.Billing.ConsoleCommon",
]);

/** All authored locales, including disabled ones; root is the repository root. */
export async function readCatalogs({ root = REPOSITORY_ROOT } = {}) {
  const directory = path.join(root, "messages");
  const locales = (await readdir(directory, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort();
  const catalogs = {};
  for (const locale of locales) {
    const catalog = {};
    for (const file of await resourceFiles(path.join(directory, locale))) {
      mergeMessages({ target: catalog, source: JSON.parse(await readFile(file, "utf8")) });
    }
    catalogs[locale] = catalog;
  }
  return catalogs;
}

/** Write logical catalogs to deterministic domain files; unchanged files retain their bytes. */
export async function writeCatalogs({ catalogs, root = REPOSITORY_ROOT }) {
  for (const [locale, catalog] of Object.entries(catalogs)) {
    const written = new Set();
    for (const { namespace, messages } of splitCatalog(catalog)) {
      const file = path.join(root, "messages", locale, `${modulePath(namespace)}.json`);
      written.add(file);
      await mkdir(path.dirname(file), { recursive: true });
      const next = `${JSON.stringify(messages, null, 2)}\n`;
      const current = await readFile(file, "utf8").catch((error) => {
        if (error.code !== "ENOENT") {
          throw error;
        }
        return null;
      });
      if (current !== next) {
        await writeFile(file, next);
      }
    }
    for (const file of await resourceFiles(path.join(root, "messages", locale))) {
      if (!written.has(file)) {
        await unlink(file);
      }
    }
  }
}

/** A resource keeps its logical namespace envelope so merging never changes public keys. */
export function splitCatalog(catalog) {
  const modules = [];
  function visit({ value, namespace }) {
    if (SPLIT_NAMESPACES.has(namespace)) {
      for (const [key, child] of Object.entries(value)) {
        visit({ value: child, namespace: namespace ? `${namespace}.${key}` : key });
      }
    } else {
      const remainder = { ...value };
      for (const [key, child] of Object.entries(value)) {
        if (EXTRACT_NAMESPACES.has(`${namespace}.${key}`)) {
          visit({ value: child, namespace: `${namespace}.${key}` });
          delete remainder[key];
        }
      }
      const messages = namespace.split(".").reduceRight((child, key) => ({ [key]: child }), remainder);
      modules.push({ namespace, messages });
    }
  }
  visit({ value: catalog, namespace: "" });
  const namespacesByPath = new Map();
  for (const { namespace } of modules) {
    const resourcePath = modulePath(namespace);
    const previous = namespacesByPath.get(resourcePath);
    if (previous !== undefined) {
      throw new Error(`Message resource path collision "${resourcePath}" between "${previous}" and "${namespace}"`);
    }
    namespacesByPath.set(resourcePath, namespace);
  }
  return modules;
}

export function modulePath(namespace) {
  return namespace.split(".").map((segment) => segment
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()).join("/");
}

function mergeMessages({ target, source }) {
  for (const [key, value] of Object.entries(source)) {
    if (value !== null && typeof value === "object" && !Array.isArray(value)) {
      target[key] ??= {};
      mergeMessages({ target: target[key], source: value });
    } else {
      if (Object.hasOwn(target, key)) {
        throw new Error(`Overlapping message resource: ${key}`);
      }
      target[key] = value;
    }
  }
}

async function resourceFiles(directory) {
  const files = [];
  for (const entry of (await readdir(directory, { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name))) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      files.push(...await resourceFiles(file));
    } else if (entry.name.endsWith(".json")) {
      files.push(file);
    }
  }
  return files;
}
