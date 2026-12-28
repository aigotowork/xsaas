/** @aiPurpose Validate bounded check selections and caller-owned snapshots using core schemas. */
import { SEO_MAX_SOURCES } from "@xsaas/app/config/constants/seo.ts";
import { timestampString, maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { candidateRefKey } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { SEO_CHECK_ADMIN_MAX_PAGES, SEO_CHECK_INPUT_MAX_BYTES, SEO_CHECK_INPUT_MAX_PAGES, type SeoCheckInput } from "@xsaas/saas-server/modules/seo/checks/protocol/index.ts";
import { pageFactsSchema, pageKeySchema, seoResolutionSchema, sourceReadStateSchema } from "./seo.schema.ts";

const isoDate = maxString(40).check(timestampString());
const count = z.number().int().min(0).max(50_000);
const inventoryCount = z.discriminatedUnion("state", [
  z.object({ state: z.literal("known"), value: count }),
  z.object({ state: z.literal("unknown"), observed: count, reason: z.literal("incomplete") }),
]);
const directoryDiagnostic = z.object({
  code: z.enum(["directory.deadline_exceeded", "directory.byte_budget_exceeded", "directory.candidate_limit_exceeded", "directory.invalid_facts"]),
  sourceId: (maxString(256)).optional(),
});

/** @aiUsage Use in admin actions; URLs and runtime transports are never accepted. */
export const seoCheckPagesSchema = z.strictObject({
  pages: z.array(pageKeySchema).min(1).max(SEO_CHECK_ADMIN_MAX_PAGES),
});

/** @aiUsage Use for the admin sitemap action, which accepts no client-selected URL. */
export const seoCheckSitemapSchema = z.strictObject({});

const inputSchema = z.object({
  schemaVersion: z.literal("seo-check-input/1"), inputId: maxString(64).min(1), capturedAt: isoDate,
  basis: z.object({
    rulesVersion: z.literal("1"),
    directoryBasis: z.object({
      collectedAt: isoDate, configurationRevision: maxString(256), contentRelease: maxString(256),
      completeness: z.enum(["complete", "incomplete", "conflicted"]),
      sources: z.array(sourceReadStateSchema).max(SEO_MAX_SOURCES),
      diagnostics: z.array(directoryDiagnostic).max(SEO_MAX_SOURCES + 4),
    }),
    environment: z.enum(["production", "preview", "development"]),
    canonicalSiteUrl: maxString(2048).url(),
  }),
  pages: z.array(pageFactsSchema).max(SEO_CHECK_INPUT_MAX_PAGES),
  resolutions: z.array(seoResolutionSchema).max(SEO_CHECK_INPUT_MAX_PAGES),
  scope: z.object({
    kind: z.enum(["whole-directory", "selection"]), total: inventoryCount,
    omissions: z.array(maxString(256)).max(100),
  }),
});

/** @aiUsage Validate an untrusted JSON file before any rules or HTTP work. */
export function parseSeoCheckInput(value: unknown): SeoCheckInput {
  const input = inputSchema.parse(value);
  if (new TextEncoder().encode(JSON.stringify(input)).byteLength > SEO_CHECK_INPUT_MAX_BYTES) {
    throw new Error("CHECK_INPUT_INVALID");
  }
  const ids = new Set(input.pages.map((page) => candidateRefKey(page.candidate)));
  if (ids.size !== input.pages.length || input.resolutions.length !== input.pages.length
    || new Set(input.resolutions.map((seo) => candidateRefKey(seo.candidate))).size !== ids.size
    || input.resolutions.some((seo) => !ids.has(candidateRefKey(seo.candidate)))) {
    throw new Error("CHECK_INPUT_INVALID");
  }
  return input;
}
