/** @aiPurpose Pin bounded SEO navigation and lossless source identities. */
import { describe, expect, it } from "vitest";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE, MAX_ADMIN_TABLE_PAGE_SIZE, SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { SEO_DIRECTORY_MAX_CANDIDATES, SEO_PATH_MAX_LENGTH } from "@xsaas/app/config/constants/seo.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { adminSeoCandidateQuerySchema, adminSeoDetailHref, adminSeoPagesHref, adminSeoQuerySchema, adminSeoReturnHref, parseAdminSeoQuery, toInventoryQuery } from "./admin-seo-query.schema.ts";

describe("SEO directory query boundary", () => {
  it("rejects repeated parameters, excessive search and unsafe page offsets", () => {
    for (const query of [
      { q: ["one", "two"] }, { page: ["1", "2"] }, { page: "1.2" }, { page: "-1" }, { page: "0" },
      { page: String(Number.MAX_SAFE_INTEGER) }, { pageSize: String(MAX_ADMIN_TABLE_PAGE_SIZE + 1) },
      { q: "a".repeat(SEARCH_QUERY_MAX_LENGTH + 1) }, { sourceId: ["first", "second"] },
      { page: String(Math.ceil(SEO_DIRECTORY_MAX_CANDIDATES / DEFAULT_ADMIN_TABLE_PAGE_SIZE) + 2) },
    ]) {
      expect(parseAdminSeoQuery(query).success).toBe(false);
    }
  });

  it("rejects absolute and ambiguous path scopes using the native pathname validator", () => {
    for (const pathPrefix of ["https://example.invalid/docs", "//docs", "/../docs", "/docs/", "/docs%2fhidden", "/%GG"]) {
      expect(parseAdminSeoQuery({ pathPrefix }).success).toBe(false);
    }
  });

  it("keeps content language and page policy filters intact through navigation", () => {
    const parsed = parseAdminSeoQuery({ q: "  title  ", locale: LOCALES[0], indexable: "false", includeInSitemap: "true", page: "2" });
    expect(parsed.success).toBe(true);
    if (!parsed.success) {
      return;
    }
    expect(toInventoryQuery(parsed.data)).toMatchObject({ search: "title", locale: LOCALES[0], indexable: false, includeInSitemap: true, offset: DEFAULT_ADMIN_TABLE_PAGE_SIZE });
    const href = adminSeoPagesHref(parsed.data);
    expect(parseAdminSeoQuery(Object.fromEntries(new URL(href, "https://example.invalid").searchParams))).toMatchObject({ success: true, data: parsed.data });
  });

  it("retains each source identity field without inventing a composite target", () => {
    const candidate = { source: { kind: "mdx" as const, sourceId: "docs-source", recordId: "指南/a & b#?" }, contentLocale: LOCALES[0] };
    const href = adminSeoDetailHref({ candidate });
    const parsed = adminSeoCandidateQuerySchema.parse(Object.fromEntries(new URL(href, "https://example.invalid").searchParams));
    expect(parsed).toEqual({ ...candidate.source, contentLocale: candidate.contentLocale });
    expect(adminSeoCandidateQuerySchema.safeParse({ ...parsed, sourceId: ["one", "two"] }).success).toBe(false);
  });

  it("only restores known bounded directory state", () => {
    const query = parseAdminSeoQuery({ view: "tree", parentPath: "/docs", sourceId: "docs-source" });
    expect(query.success).toBe(true);
    if (!query.success) {
      return;
    }
    const href = adminSeoDetailHref({ candidate: { source: { kind: "code", sourceId: "code", recordId: "route" }, contentLocale: LOCALES[0] }, query: query.data });
    expect(adminSeoReturnHref({ value: new URL(href, "https://example.invalid").searchParams.get("return") ?? undefined })).toEqual({ href: adminSeoPagesHref(query.data), lost: false });
    for (const value of ["https://example.invalid", "q=one&q=two", "redirect=https://example.invalid", "page=0", ["q=one"]]) {
      expect(adminSeoReturnHref({ value })).toEqual({ href: "/admin/seo/pages", lost: true });
    }
  });

  it("signals when the return context exceeds its URL budget", () => {
    const query = adminSeoQuerySchema.parse({ pathPrefix: `/${"a".repeat(SEO_PATH_MAX_LENGTH - 1)}` });
    const href = adminSeoDetailHref({ candidate: { source: { kind: "code", sourceId: "code", recordId: "route" }, contentLocale: LOCALES[0] }, query });
    const params = new URL(href, "https://example.invalid").searchParams;
    expect(params.has("return")).toBe(false);
    expect(adminSeoReturnHref({ value: undefined, omitted: params.get("returnOmitted") ?? undefined })).toEqual({ href: "/admin/seo/pages", lost: true });
  });
});
