/** @aiPurpose Bound SEO directory URL state and preserve stable source identities. */
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, DEFAULT_ADMIN_TABLE_PAGE_SIZE, SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { SEO_PATH_MAX_LENGTH } from "@xsaas/app/config/constants/seo.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import type { CandidateRef, InventoryQuery } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { candidateRefSchema, inventoryQuerySchema, pageKeySchema } from "./seo.schema.ts";

const queryFields = inventoryQuerySchema.shape;

/** @aiPurpose Validate URL filters independently of the UI locale. @aiUsage Parse directory search parameters before any source read. */
export const adminSeoQuerySchema = z.object({
  q: (maxString(SEARCH_QUERY_MAX_LENGTH).trim()).optional(),
  sourceId: queryFields.sourceId,
  collection: queryFields.collection,
  locale: queryFields.locale,
  publication: queryFields.publication,
  indexable: z.enum(["true", "false"]).optional(),
  includeInSitemap: z.enum(["true", "false"]).optional(),
  reasonCode: queryFields.reasonCode,
  diagnosticCode: queryFields.diagnosticCode,
  pathPrefix: queryFields.pathPrefix,
  view: z.enum(["list", "tree"]).prefault("list"),
  parentPath: pageKeySchema.shape.pathname.prefault("/"),
  page: (z.number().int().min(1)).prefault(1),
  pageSize: (z.union(ADMIN_TABLE_PAGE_SIZE_OPTIONS.map((value) => z.literal(value)))).prefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE),
}).refine((query) => queryFields.offset.safeParse((query.page - 1) * query.pageSize).success);

/** @aiPurpose Validate the four stable candidate URL fields with native source validators. @aiUsage Detail links, including unmapped candidates. */
export const adminSeoCandidateQuerySchema = z.object({
  ...candidateRefSchema.shape.source.shape,
  contentLocale: candidateRefSchema.shape.contentLocale,
});

export type AdminSeoQuery = z.output<typeof adminSeoQuerySchema>;
export type AdminSeoSearchParams = Record<string, string | string[] | undefined>;

/** @aiPurpose Reject duplicate filters and unsafe windows without silently changing the target. @aiUsage RSC directory and bounded return-context parsing. */
export function parseAdminSeoQuery(params: AdminSeoSearchParams) {
  const fields: Record<string, unknown> = {};
  for (const key of Object.keys(adminSeoQuerySchema.shape)) {
    const value = params[key];
    if (Array.isArray(value)) {
      return { success: false as const };
    }
    if (value !== undefined && value !== "") {
      fields[key] = key === "page" || key === "pageSize" ? (/^[1-9]\d*$/u.test(value) ? Number(value) : NaN) : value;
    }
  }
  return adminSeoQuerySchema.safeParse(fields);
}

/** @aiPurpose Map validated display state to the core's bounded query. @aiUsage Never filter a paginated result in the UI. */
export function toInventoryQuery(query: AdminSeoQuery): InventoryQuery {
  return {
    offset: (query.page - 1) * query.pageSize, limit: query.pageSize,
    search: query.q || undefined, sourceId: query.sourceId, collection: query.collection,
    locale: query.locale, publication: query.publication,
    indexable: query.indexable === undefined ? undefined : query.indexable === "true",
    includeInSitemap: query.includeInSitemap === undefined ? undefined : query.includeInSitemap === "true",
    reasonCode: query.reasonCode, diagnosticCode: query.diagnosticCode, pathPrefix: query.pathPrefix,
  };
}

/** @aiPurpose Serialize only known directory fields for navigation. @aiUsage Filter, tree, paging and return links. */
export function adminSeoPagesHref(query: Partial<AdminSeoQuery> = {}): string {
  const params = new URLSearchParams();
  for (const key of Object.keys(adminSeoQuerySchema.shape)) {
    const value = query[key as keyof AdminSeoQuery];
    if (value !== undefined && value !== "") {
      params.set(key, String(value));
    }
  }
  const search = params.toString();
  return `/admin/seo/pages${search ? `?${search}` : ""}`;
}

/** @aiPurpose Keep candidate identity independent of path spelling and publication. @aiUsage Every directory and conflict detail link. */
export function adminSeoDetailHref({ candidate, query }: { candidate: CandidateRef; query?: AdminSeoQuery }): string {
  const params = new URLSearchParams({ ...candidate.source, contentLocale: candidate.contentLocale });
  if (query) {
    const context = adminSeoPagesHref(query).split("?")[1] ?? "";
    if (context.length <= SEO_PATH_MAX_LENGTH) {
      params.set("return", context);
    } else {
      params.set("returnOmitted", "true");
    }
  }
  return `/admin/seo/pages/detail?${params.toString()}`;
}

/** @aiPurpose Restore only bounded directory state, never an arbitrary return URL. @aiUsage Detail back navigation. */
export function adminSeoReturnHref({ value, omitted }: { value: string | string[] | undefined; omitted?: string | string[] }): { href: string; lost: boolean } {
  if (omitted !== undefined) {
    return { href: adminSeoPagesHref(), lost: true };
  }
  if (value === undefined) {
    return { href: adminSeoPagesHref(), lost: false };
  }
  if (typeof value !== "string" || value.length > SEO_PATH_MAX_LENGTH) {
    return { href: adminSeoPagesHref(), lost: true };
  }
  const params: AdminSeoSearchParams = {};
  for (const [key, field] of new URLSearchParams(value)) {
    if (!(key in adminSeoQuerySchema.shape) || params[key] !== undefined) {
      return { href: adminSeoPagesHref(), lost: true };
    }
    params[key] = field;
  }
  const parsed = parseAdminSeoQuery(params);
  return parsed.success ? { href: adminSeoPagesHref(parsed.data), lost: false } : { href: adminSeoPagesHref(), lost: true };
}
