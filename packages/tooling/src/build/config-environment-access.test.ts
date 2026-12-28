import { readFileSync } from "node:fs";
import path from "node:path";
import { resolveApplicationContext } from "../application/context.mjs";

import { expect, test } from "vitest";

import { getConfigDefinitions } from "@xsaas/app/config/definitions.ts";
import { parseWranglerConfig } from "../utils/parse-wrangler.mjs";
import { sourceFiles } from "./source-files";

const application = resolveApplicationContext();
const SOURCE_ROOTS = [path.join(application.hostRoot, "src"), path.join(application.hostRoot, "worker-entrypoint.ts"),
  path.join(application.appRoot, "server"), path.join(application.clientRoot, "src"), path.join(application.adminRoot, "src"),
  ...["saas-server", "saas-client", "saas-admin", "saas-vinext", "saas-cloudflare", "ui", "i18n"]
    .map((name) => path.join(application.repoRoot, "packages", name, "src"))];
const SCALAR_NAMES = new Set([
  ...getConfigDefinitions().map(({ name }) => name),
  ...Object.keys(parseWranglerConfig().vars ?? {}),
]);
// Keep overlapping members visible, such as the env read in holder.env.AUTH_SECRET.
const WORKER_PROPERTY_READ = /\b(?=(\w+)\s*(?:\??\.\s*(\w+)\b|(?:\?\.)?\[\s*["']([^"']+)["']\s*\]))/g;

test("application environment reads stay at the config boundary", () => {
  const violations: string[] = [];
  for (const file of sourceFiles({ roots: SOURCE_ROOTS, excludeDirectories: ["tests"] })) {
    if (/\.(?:test|spec)\./.test(file)) {
      continue;
    }
    if (hasApplicationEnvironmentRead(readFileSync(file, "utf8"))) {
      violations.push(path.relative(application.repoRoot, file));
    }
  }
  expect(violations).toEqual([]);
});

test("environment read selection preserves scalar, alias and non-scalar boundaries", () => {
  const scalar = SCALAR_NAMES.values().next().value;
  expect(scalar).toBeDefined();
  for (const source of [
    `env.${scalar}`, `env?.${scalar}`, `env["${scalar}"]`, `env?.['${scalar}']`,
    `holder.env.${scalar}`, `holder.env["${scalar}"]`, `ordinary.${scalar}; env.${scalar}`,
    `import { env as bindings } from "cloudflare:workers"; bindings.${scalar}`,
    `import { env as bindings } from "cloudflare:workers"; bindings?.["${scalar}"]`,
    `import { env as bindings } from "cloudflare:workers"; holder.bindings.${scalar}`,
    "env.STRIPE_PRICE_CUSTOM_1", "env['STRIPE_PRICE_CUSTOM_1']",
    "process.env.ANY_VALUE", "process ['env'].ANY_VALUE", "import.meta.env.ANY_VALUE",
  ]) {
    expect({ source, violation: hasApplicationEnvironmentRead(source) }).toEqual({ source, violation: true });
  }
  for (const source of [
    "process.env.NODE_ENV", "env.KV_STORE", "env['__UNDECLARED_SCALAR__']", "env.STRIPE_PRICE_",
    `const environment = {}; ordinary.${scalar}`,
    `import { env as bindings } from "cloudflare:workers"; ordinary.${scalar}`,
    `const text = "environment"; ordinary["${scalar}"]`,
  ]) {
    expect({ source, violation: hasApplicationEnvironmentRead(source) }).toEqual({ source, violation: false });
  }
});

function hasApplicationEnvironmentRead(source: string): boolean {
  const businessReads = source.replace(/\bprocess\.env\.NODE_ENV\b/g, "");
  if (/\bprocess\s*(?:\.\s*env|\[\s*["']env["']\s*\])|\bimport\s*\.\s*meta\s*\.\s*env/.test(businessReads)) {
    return true;
  }
  if (!/\benv\b/.test(source)) {
    return false;
  }
  const workerAliases = new Set(["env", ...Array.from(source.matchAll(/\benv\s+as\s+(\w+)/g), (match) => match[1])]);
  for (const match of source.matchAll(WORKER_PROPERTY_READ)) {
    const name = match[2] ?? match[3];
    if (workerAliases.has(match[1]) && (SCALAR_NAMES.has(name) || /^STRIPE_PRICE_[A-Z0-9_]+$/.test(name))) {
      return true;
    }
  }
  return false;
}
