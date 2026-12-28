/** @aiPurpose Validate bounded page facts and frozen SEO expectations at input boundaries. */
import { CMS_MEDIA_ALT_MAX_LENGTH, CMS_SEO_DESCRIPTION_MAX_LENGTH, CMS_TITLE_MAX_LENGTH, ID_MAX_LENGTH, MAX_ADMIN_TABLE_PAGE_SIZE, SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { SEO_DIRECTORY_MAX_CANDIDATES, SEO_PATH_MAX_LENGTH } from "@xsaas/app/config/constants/seo.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { timestampString, maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { isValidPagePathname } from "@xsaas/saas-server/modules/seo/identity/index.ts";
import { SEO_ISSUE_CODES, SEO_REASON_CODES } from "@xsaas/saas-server/modules/seo/policy/index.ts";
import { idField } from "../../../contracts/schemas/fields";

const pathField = maxString(SEO_PATH_MAX_LENGTH).refine(isValidPagePathname);
const urlField = maxString(SEO_PATH_MAX_LENGTH);
const dateField = maxString(40).check(timestampString());
const titleField = maxString(CMS_TITLE_MAX_LENGTH);
const descriptionField = maxString(CMS_SEO_DESCRIPTION_MAX_LENGTH);
const imageSchema = z.object({
  url: urlField,
  alt: maxString(CMS_MEDIA_ALT_MAX_LENGTH),
  width: (z.number().int().min(1).max(100_000)).optional(),
  height: (z.number().int().min(1).max(100_000)).optional(),
});
const localeField = z.enum(LOCALES);

export const pageKeySchema = z.object({ pathname: pathField, locale: localeField });
export const candidateRefSchema = z.object({
  source: z.object({ kind: z.enum(["code", "mdx", "cms"]), sourceId: idField(), recordId: idField() }),
  contentLocale: localeField,
});
export const adminSourceLocatorSchema = z.object({
  candidate: candidateRefSchema,
  editorPath: (maxString(SEO_PATH_MAX_LENGTH).refine((value) => isValidPagePathname(value) && (value === "/admin/cms" || value.startsWith("/admin/cms/")))).optional(),
  repositoryPath: (maxString(SEO_PATH_MAX_LENGTH).refine((value) => value.length > 0 && !value.startsWith("/") && !value.includes("\\") && !value.includes(":") && value.split("/").every((segment) => segment !== ".." && segment !== ".") && !/[\u0000-\u001f\u007f]/.test(value))).optional(),
});
const routeSchema = z.discriminatedUnion("state", [
  z.discriminatedUnion("rendition", [
  z.object({ state: z.literal("served"), key: pageKeySchema, contentLocale: localeField, rendition: z.literal("real") }),
  z.object({ state: z.literal("served"), key: pageKeySchema, contentLocale: localeField, rendition: z.literal("fallback"), fallbackTarget: pageKeySchema }),
  ]),
  z.object({ state: z.literal("redirect"), key: pageKeySchema, target: z.union([pageKeySchema, urlField]), status: z.literal([301, 302, 307, 308]) }),
  z.object({ state: z.literal("not-found"), key: pageKeySchema, status: z.literal([404, 410]) }),
  z.object({ state: z.literal("unmapped") }),
]);

/** @aiUsage Parse each lightweight source item before retaining it in a directory. */
export const pageFactsSchema = z.object({
  candidate: candidateRefSchema,
  translationGroupId: idField(),
  collection: idField(),
  kind: z.enum(["static", "article", "docs-article", "listing", "tag", "author", "docs-group", "search", "application"]),
  publication: z.discriminatedUnion("state", [
    z.object({ state: z.enum(["published", "draft", "archived"]) }),
    z.object({ state: z.literal("scheduled"), scheduledAt: dateField }),
  ]),
  access: z.enum(["public", "authenticated", "admin", "preview"]),
  route: routeSchema,
  title: titleField,
  description: descriptionField.optional(),
  image: imageSchema.optional(),
  publishedAt: dateField.optional(),
  modified: (z.object({ at: dateField, basis: z.enum(["source-content", "reviewed-date", "derived-content"]) })).optional(),
  contentPresence: z.enum(["present", "empty", "unknown"]),
  pagination: (z.object({
    page: z.number().int().min(1).max(SEO_DIRECTORY_MAX_CANDIDATES),
    totalPages: z.number().int().min(0).max(SEO_DIRECTORY_MAX_CANDIDATES),
  })).optional(),
  markdown: z.object({ pathname: pathField }).optional(),
  seo: z.object({
    title: titleField.optional(), description: descriptionField.optional(), socialImage: imageSchema.optional(),
    indexing: z.enum(["inherit", "allow", "deny"]).optional(),
    sitemap: z.enum(["inherit", "include", "exclude"]).optional(),
    canonical: (z.object({ url: urlField, reason: maxString(500).min(1) })).optional(),
  }),
});
const reasonSchema = z.object({ code: z.enum(SEO_REASON_CODES), origin: z.enum(["environment", "source", "route", "collection", "page", "kind"]) });

/** @aiUsage Validate downloaded/frozen expectations without accepting executable source data. */
export const seoResolutionSchema = z.object({
  candidate: candidateRefSchema, key: pageKeySchema.optional(), contentLocale: localeField.optional(),
  title: titleField, documentTitle: maxString(CMS_TITLE_MAX_LENGTH * 2 + 100), description: descriptionField.optional(),
  canonical: urlField.optional(),
  languages: z.partialRecord(z.enum([...LOCALES, "x-default"]), urlField),
  indexable: z.boolean(), includeInSitemap: z.boolean(),
  indexReasons: z.array(reasonSchema).max(SEO_REASON_CODES.length),
  sitemapReasons: z.array(reasonSchema).max(SEO_REASON_CODES.length),
  robots: z.object({ index: z.boolean(), follow: z.boolean() }),
  social: z.object({ title: titleField, description: descriptionField.optional(), url: urlField.optional(), image: imageSchema.optional() }),
  openGraph: z.object({
    type: z.enum(["website", "article"]), siteName: titleField, locale: maxString(32),
    localeAlternates: z.array(maxString(32)).max(LOCALES.length),
    publishedAt: dateField.optional(), modifiedAt: dateField.optional(),
  }),
  twitterCreator: (maxString(ID_MAX_LENGTH)).optional(),
  markdownAlternate: (z.object({ url: urlField, contentType: z.literal("text/markdown") })).optional(),
  lastModified: dateField.optional(),
  issues: z.array(z.object({ code: z.enum(SEO_ISSUE_CODES), severity: z.enum(["error", "warning"]) })).max(SEO_ISSUE_CODES.length),
});

export const inventoryQuerySchema = z.object({
  offset: z.number().int().min(0).max(SEO_DIRECTORY_MAX_CANDIDATES),
  limit: z.number().int().min(1).max(MAX_ADMIN_TABLE_PAGE_SIZE),
  search: (maxString(SEARCH_QUERY_MAX_LENGTH)).optional(), sourceId: idField().optional(), collection: idField().optional(),
  locale: localeField.optional(), publication: z.enum(["published", "draft", "scheduled", "archived"]).optional(),
  indexable: z.boolean().optional(), includeInSitemap: z.boolean().optional(),
  reasonCode: z.enum(SEO_REASON_CODES).optional(), diagnosticCode: z.enum(SEO_ISSUE_CODES).optional(), pathPrefix: pathField.optional(),
});

export const sourceReadStateSchema = z.object({
  sourceId: idField(), state: z.enum(["complete", "disabled", "failed", "configuration-error"]),
  disabledReason: z.literal("unselected").optional(), revision: (maxString(ID_MAX_LENGTH)).optional(),
  failureCode: z.enum(["unavailable", "invalid-manifest", "limit-exceeded", "deadline-exceeded", "configuration-conflict", "changed-during-read"]).optional(),
});

