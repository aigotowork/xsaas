import { resolveApplicationContext } from "../application/context.mjs";
/** Derive literal ICU types, symbol descriptors and explicit lazy imports from authored resources. */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { modulePath, readCatalogs, splitCatalog } from "./catalogs.mjs";

const REPOSITORY_ROOT = resolveApplicationContext().appRoot;
const HEADER = "/** @aiPurpose Generated message contracts; regenerate with node scripts/i18n/generate.mjs. */\n";
const RESERVED_MESSAGE_MEMBERS = new Set(["has", "format", "rich", "markup", "then"]);

/** check reports stale generated outputs without writing them. */
export async function generateMessages({ root = REPOSITORY_ROOT, sourceLocale = "en", check = false, catalogs: providedCatalogs } = {}) {
  const catalogs = providedCatalogs ?? await readCatalogs({ root });
  const source = catalogs[sourceLocale];
  if (!source) {
    throw new Error(`Missing source locale: ${sourceLocale}`);
  }
  const modules = splitCatalog(source).map(({ namespace }) => namespace);
  const interfaces = [];
  const descriptors = [];
  const staticMetadataNamespaces = [];
  const interfaceNamespaces = new Map();
  const descriptorNamespaces = new Map();
  function visit({ value, segments }) {
    const name = interfaceName(segments);
    const symbol = `${name[0].toLowerCase()}${name.slice(1)}`;
    const namespace = segments.join(".");
    claimGeneratedName({ names: interfaceNamespaces, name, namespace, kind: "interface" });
    claimGeneratedName({ names: descriptorNamespaces, name: symbol, namespace, kind: "descriptor" });
    const members = [];
    for (const [key, child] of Object.entries(value)) {
      if (RESERVED_MESSAGE_MEMBERS.has(key) || (key === "raw" && !isStaticMetadataMessage(child))) {
        throw new Error(`Reserved message helper at "${namespace}.${key}"; choose another authored key`);
      }
      const type = Array.isArray(child) ? "MessageRaw<readonly string[]>"
        : typeof child === "string" ? `MessageCall<${JSON.stringify(child)}>`
          : interfaceName([...segments, key]);
      members.push(`  readonly ${JSON.stringify(key)}: ${type};`);
      if (typeof child === "object" && !Array.isArray(child)) {
        visit({ value: child, segments: [...segments, key] });
      }
    }
    const catalogType = `MessageCatalog${segments.map((segment) => `[${JSON.stringify(segment)}]`).join("")}`;
    interfaces.push(`export interface ${name} extends MessageObject<${catalogType}> {\n${members.join("\n")}\n}`);
    if (isStaticMetadataMessage(value.title) && isStaticMetadataMessage(value.description)) {
      staticMetadataNamespaces.push(namespace);
    }
    descriptors.push(`export const ${symbol}: MessageModule<${name}, ${JSON.stringify(namespace)}> = { namespace: ${JSON.stringify(namespace)} };`);
  }
  for (const [key, value] of Object.entries(source)) {
    visit({ value, segments: [key] });
  }
  const loaders = Object.keys(catalogs).map((locale) => {
    const available = splitCatalog(catalogs[locale]).map(({ namespace }) => namespace);
    if (JSON.stringify(available.sort()) !== JSON.stringify([...modules].sort())) {
      throw new Error(`Resource modules differ for locale: ${locale}`);
    }
    const entries = modules.map((namespace) => `    ${JSON.stringify(namespace)}: async () => (await import(${JSON.stringify(`../../messages/${locale}/${modulePath(namespace)}.json`)})).default,`);
    return `  ${JSON.stringify(locale)}: {\n${entries.join("\n")}\n  },`;
  });
  const outputs = {
    "fallbacks.ts": `${HEADER}import type { Locale } from "@xsaas/app/config/i18n/config.ts";\n\nexport const MESSAGE_FALLBACKS = ${JSON.stringify(Object.fromEntries(Object.entries(catalogs).map(([locale, catalog]) => [locale, catalog.Client.Errors.unexpected])), null, 2)} satisfies Record<Locale, string>;\n`,
    "catalog.d.ts": `${HEADER}export interface MessageCatalog ${literalObject(source)}\n\nexport type StaticMetadataNamespace = ${staticMetadataNamespaces.map((namespace) => JSON.stringify(namespace)).join("\n  | ") || "never"};\n`,
    "messages.ts": `${HEADER}import type { MessageCall, MessageModule, MessageObject, MessageRaw } from "@xsaas/i18n/message-functions.ts";\nimport type { MessageCatalog } from "./catalog.d.ts";\n\n${interfaces.join("\n\n")}\n\n${descriptors.join("\n")}\n`,
    "resource-loaders.ts": `${HEADER}import type { Locale } from "@xsaas/app/config/i18n/config.ts";\nimport type { MessageTree } from "@xsaas/i18n/message-catalogs.ts";\n\nexport const RESOURCE_NAMESPACES = ${JSON.stringify(modules, null, 2)} as const;\n\nexport const RESOURCE_LOADERS = {\n${loaders.join("\n")}\n} satisfies Record<Locale, Record<(typeof RESOURCE_NAMESPACES)[number], () => Promise<MessageTree>>>;\n`,
  };
  const directory = path.join(root, "generated/i18n");
  if (!check) {
    await mkdir(directory, { recursive: true });
  }
  const stale = [];
  for (const [name, content] of Object.entries(outputs)) {
    const file = path.join(directory, name);
    const current = await readFile(file, "utf8").catch((error) => {
      if (error.code !== "ENOENT") {
        throw error;
      }
      return null;
    });
    if (current === content) {
      continue;
    }
    stale.push(file);
    if (!check) {
      await writeFile(file, content);
    }
  }
  if (check && stale.length > 0) {
    throw new Error(`Stale generated i18n contracts: ${stale.join(", ")}`);
  }
  return { modules: modules.length, locales: Object.keys(catalogs), files: Object.keys(outputs) };
}

function literalObject(value) {
  if (Array.isArray(value)) {
    return "string[]";
  }
  if (typeof value === "string") {
    return JSON.stringify(value);
  }
  return `{\n${Object.entries(value).map(([key, child]) => `${JSON.stringify(key)}: ${literalObject(child)};`).join("\n")}\n}`;
}

function interfaceName(segments) {
  return `${segments.map((segment) => segment.replace(/[^A-Za-z0-9_$]/g, (character) => `_${character.codePointAt(0).toString(16)}_`)).join("")}Messages`;
}

function claimGeneratedName({ names, name, namespace, kind }) {
  if (!/^[A-Za-z_$][A-Za-z0-9_$]*$/.test(name)) {
    throw new Error(`Invalid generated ${kind} "${name}" for namespace "${namespace}"`);
  }
  const previous = names.get(name);
  if (previous !== undefined) {
    throw new Error(`Generated ${kind} collision "${name}" between "${previous}" and "${namespace}"`);
  }
  names.set(name, namespace);
}

function isStaticMetadataMessage(value) {
  return typeof value === "string" && !value.includes("{") && !/<\/?[A-Za-z][A-Za-z0-9]*>/.test(value);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = await generateMessages({ check: process.argv.includes("--check") });
  process.stdout.write(`${result.modules} message modules; locales: ${result.locales.join(", ")}\n`);
}
