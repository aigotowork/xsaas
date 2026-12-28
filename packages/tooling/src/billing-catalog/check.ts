import { resolveApplicationContext } from "../application/context.mjs";
import { readApplicationHistory } from "../application/history.mjs";
import { execFile } from "node:child_process";
import { readFile, readdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";

import { sourcesFromRelease, validateCatalogManifest } from "@xsaas/saas-server/modules/billing/catalog/registry.ts";
import { catalogManifestSchema, catalogReleaseSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { CatalogSources } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";

const application = resolveApplicationContext();
const MANIFEST_PATH = resolve(application.catalogRoot, "manifest.json");
const REPOSITORY_ROOT = application.repoRoot;
const execFileAsync = promisify(execFile);
const snapshotSchema = z.strictObject({ manifest: catalogManifestSchema, sources: z.record(z.string().max(300), z.unknown()) });
const inlineBaselineSchema = z.strictObject({
  schemaVersion: z.literal(1),
  releases: z.array(z.strictObject({ id: z.string().max(128), catalog: catalogReleaseSchema })).max(10_000),
  sales: catalogManifestSchema.shape.sales,
});

export async function validateBillingCatalog({ baselineRef = process.env.BILLING_CATALOG_BASELINE_REF ?? "HEAD", baselineFile }: { baselineRef?: string; baselineFile?: string } = {}) {
  const current = await loadCatalogSources();
  const baseline = baselineFile ? snapshotSchema.parse(JSON.parse(await readFile(resolve(baselineFile), "utf8"))) : await readGitBaseline(baselineRef);
  const registry = validateCatalogManifest({ current, baseline });
  return { registry, baseline: baseline === undefined ? "initial_release" : "compared" } as const;
}

export async function loadCatalogSources(): Promise<CatalogSources> {
  const manifest = catalogManifestSchema.parse(JSON.parse(await readFile(resolve(REPOSITORY_ROOT, MANIFEST_PATH), "utf8")));
  const paths = manifest.releases.flatMap((release) => release.definitions);
  const sources: Record<string, unknown> = {};
  // Sequential bounded reads keep large downstream catalogs from exhausting file descriptors.
  for (const path of paths) {
    sources[path] = JSON.parse(await readFile(resolve(application.catalogRoot, path), "utf8")) as unknown;
  }
  const files = await readdir(application.catalogRoot, { recursive: true });
  const unlisted = files.find((path) => path.endsWith(".json") && path !== "manifest.json" && !paths.includes(path));
  if (unlisted) {
    throw new Error(`catalog_unlisted_source: ${unlisted}`);
  }
  return { manifest, sources };
}

async function readGitBaseline(ref: string): Promise<CatalogSources | undefined> {
  if (!ref || ref.startsWith("-") || /[\s:]/.test(ref)) {
    throw new Error("catalog_invalid_baseline_ref");
  }
  const baseline = await readApplicationHistory({ context: application, ref, currentPath: MANIFEST_PATH,
    legacyPath: application.catalogHistoryRoot ? `${application.catalogHistoryRoot}/manifest.json` : undefined });
  if (!baseline) {
    return undefined;
  }
  const raw: unknown = JSON.parse(baseline.content);
  const baselineRoot = baseline.path.slice(0, -"manifest.json".length);
  const inline = inlineBaselineSchema.safeParse(raw);
  // Existing git history includes the original inline layout; compare its rules after file extraction.
  if (inline.success) {
    const sources: Record<string, unknown> = {};
    const releases = inline.data.releases.map((release) => {
      const definitions = sourcesFromRelease(release.catalog);
      Object.assign(sources, definitions);
      return { id: release.id, definitions: Object.keys(definitions) };
    });
    return { manifest: { schemaVersion: 1, releases, sales: inline.data.sales }, sources };
  }
  const manifest = catalogManifestSchema.parse(raw);
  const sources: Record<string, unknown> = {};
  for (const path of manifest.releases.flatMap((release) => release.definitions)) {
    const result = await execFileAsync("git", ["show", `${ref}:${baselineRoot}${path}`], { cwd: REPOSITORY_ROOT, maxBuffer: 16 * 1024 * 1024 });
    sources[path] = JSON.parse(result.stdout) as unknown;
  }
  return { manifest, sources };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const options: { baselineRef?: string; baselineFile?: string } = {};
  for (let index = 0; index < args.length; index += 2) {
    const flag = args[index];
    const value = args[index + 1];
    if (!value || (flag !== "--baseline-ref" && flag !== "--baseline-file")) {
      throw new Error("Usage: node scripts/billing-catalog/check.ts [--baseline-ref REF | --baseline-file PATH]");
    }
    if (flag === "--baseline-ref") {
      options.baselineRef = value;
    } else {
      options.baselineFile = value;
    }
  }
  if (options.baselineRef && options.baselineFile) {
    throw new Error("catalog_baseline_options_conflict");
  }
  const result = await validateBillingCatalog(options);
  console.log(`Billing catalog valid: ${result.registry.document.products.length} products; published baseline ${result.baseline}.`);
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  main().catch((error: unknown) => {
    console.error(error instanceof Error ? error.message : "catalog_validation_failed");
    process.exitCode = 1;
  });
}
