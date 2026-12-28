import { beforeEach, expect, test, vi } from "vitest";
import { makePage, makeSnapshot, TEST_CONTEXT } from "@xsaas/saas-server/modules/seo/checks/tests/fixtures.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { contentContract } from "@xsaas/saas-server/contracts/public/content.ts";
import { docsSearchQuerySchema } from "@xsaas/saas-server/contracts/schemas/docs-search.schema.ts";
import { API_DOCS_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";

const DOCS_SEARCH_API_PATH = contentContract.searchPublicDocs["~orpc"].route.path ?? "";
const { readBasis } = vi.hoisted(() => ({ readBasis: vi.fn() }));
vi.mock("server-only", () => ({}));
const { buildContentLlmsTxt } = await import("../llms");
beforeEach(() => { vi.clearAllMocks(); });

test("uses the same directory basis and advertises only the proven text representation", async () => {
  const text = makePage({ markdown: { pathname: "/docs/start.md" } });
  const html = makePage({
    candidate: { source: { kind: "mdx", sourceId: "fixture", recordId: "interactive" }, contentLocale: DEFAULT_LOCALE },
    translationGroupId: "interactive", title: "Interactive page",
    route: { state: "served", key: { pathname: "/docs/interactive", locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
  });
  readBasis.mockResolvedValue({ directory: makeSnapshot([text, html]), context: TEST_CONTEXT, llmsExcludedCandidates: [] });
  const body = await buildContentLlmsTxt({ pages: { readPublicDirectoryBasis: readBasis } });
  expect(body).toContain("/docs/start.md)");
  expect(body).toContain("/docs/interactive)");
  expect(body).not.toContain("/docs/interactive.md");
  expect(readBasis).toHaveBeenCalledOnce();
});

test("excludes explicit llms candidates without changing their SEO facts", async () => {
  const page = makePage();
  readBasis.mockResolvedValue({ directory: makeSnapshot([page]), context: TEST_CONTEXT, llmsExcludedCandidates: [page.candidate] });
  expect(await buildContentLlmsTxt({ pages: { readPublicDirectoryBasis: readBasis } })).not.toContain("/docs/start)");
});

test("lists the API directory once from the content basis before search capabilities", async () => {
  const page = makePage({
    route: { state: "served", key: { pathname: API_DOCS_PATH, locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" },
    markdown: { pathname: `${API_DOCS_PATH}.md` },
  });
  readBasis.mockResolvedValue({ directory: makeSnapshot([page]), context: TEST_CONTEXT, llmsExcludedCandidates: [] });
  const body = await buildContentLlmsTxt({ pages: { readPublicDirectoryBasis: readBasis } });
  const target = `](${SITE_URL}${API_DOCS_PATH}.md)`;
  expect(body.split("\n").filter((line) => line.includes(target))).toHaveLength(1);
  expect(body.indexOf(target)).toBeLessThan(body.indexOf("## Search"));
});

test("refuses to serialize a partial content directory as a complete discovery document", async () => {
  readBasis.mockResolvedValue({ directory: { ...makeSnapshot(), completeness: "incomplete" }, context: TEST_CONTEXT, llmsExcludedCandidates: [] });
  await expect(buildContentLlmsTxt({ pages: { readPublicDirectoryBasis: readBasis } })).rejects.toThrow("unavailable");
});

test("describes the search query, locale and bounded limit contract beside the actionable URL", async () => {
  readBasis.mockResolvedValue({ directory: makeSnapshot(), context: TEST_CONTEXT, llmsExcludedCandidates: [] });
  const line = (await buildContentLlmsTxt({ pages: { readPublicDirectoryBasis: readBasis } })).split("\n").find((value) => value.includes(DOCS_SEARCH_API_PATH)) ?? "";
  const defaults = docsSearchQuerySchema.parse({ q: "authentication" });
  expect(line).toContain(`${DOCS_SEARCH_API_PATH}?q=authentication&limit=${defaults.limit}`);
  expect(line).toContain(`defaults to \`${defaults.locale}\``);
  expect(line).toContain("`q` parameter is required");
  expect(line).toContain("`limit` defaults to 8 and accepts 1-20");
  expect(line).toContain("Optional `locale`");
  for (const limit of [1, 20]) {
    expect(docsSearchQuerySchema.safeParse({ q: "authentication", limit }).success).toBe(true);
  }
  for (const input of [{ limit: 8 }, { q: "authentication", limit: 0 }, { q: "authentication", limit: 21 }]) {
    expect(docsSearchQuerySchema.safeParse(input).success).toBe(false);
  }
});
