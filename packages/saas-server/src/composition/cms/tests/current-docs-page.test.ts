import { beforeEach, describe, expect, test, vi } from "vitest";
import { CMS_DATA_CACHE_TTL } from "@xsaas/saas-server/runtime/policy/cache/data-cache.ts";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getCmsNavigationConfig } from "@xsaas/saas-server/modules/cms/navigation/cms-navigation-config.ts";
import { DOCS_SLUG } from "@xsaas/saas-server/modules/cms/navigation/docs-config.ts";
import { CACHE_TAGS } from "@xsaas/saas-server/runtime/policy/cache/cache-tags.ts";

const { tree, ancestors, adjacent, setCacheScope, redirect } = vi.hoisted(() => ({
  tree: vi.fn(), ancestors: vi.fn(), adjacent: vi.fn(), setCacheScope: vi.fn(), redirect: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-cloudflare/runtime/cache.ts", async () => ({ ...await import("@xsaas/saas-server/runtime/policy/cache/cache-tags.ts"), setCacheScope }));
vi.mock("@xsaas/saas-server/composition/cms/reads/navigation.ts", () => ({
  getCmsNavigationTree: tree,
  getCmsNavigationRedirectByPath: redirect,
  getCmsNavigationRootPath: vi.fn(),

}));

vi.mock("@xsaas/saas-server/modules/cms/navigation/index.ts", () => ({
  getCmsNavigationAncestors: ancestors,
  getCmsNavigationPrevNext: adjacent,
  getCmsNavigationNodeByResolvedPath: ({ path, nodes }: { path: string; nodes: { resolvedPath: string }[] }) =>
    nodes.find((node) => node.resolvedPath === path) ?? null,
}));

const { resolveCurrentDocsPage } = await import("@xsaas/saas-server/composition/cms/reads/current-docs-page.ts");
const { clearNavigationMemos } = await import("@xsaas/saas-server/modules/cms/navigation/navigation-memos.ts");
const BASE_PATH = getCmsNavigationConfig(DOCS_SLUG).basePath;
const LOCALE = LOCALES.find((locale) => locale !== DEFAULT_LOCALE);
const NODE = {
  id: "guide", title: "Stored title", resolvedPath: `${BASE_PATH}/guide`, nodeType: "page",
  entry: { title: "Entry title", seoDescription: "Entry description" }, children: [],
};
const GROUP = { id: "group", title: "Group", resolvedPath: BASE_PATH, entry: null, children: [NODE] };

beforeEach(() => {
  vi.clearAllMocks();
  // Each test starts on a cold isolate; otherwise the memo answers a slug an earlier test read.
  clearNavigationMemos();
  tree.mockResolvedValue([NODE]);
  ancestors.mockReturnValue([GROUP]);
  adjacent.mockReturnValue({ previous: NODE, next: null });
  redirect.mockResolvedValue(null);
});

describe("cached docs page data", () => {
  test("stores compact links and includes both navigation and redirect invalidation tags", async () => {
    const result = await resolveCurrentDocsPage({ slugParts: ["guide"], locale: DEFAULT_LOCALE });
    expect(result).toMatchObject({
      type: "page",
      breadcrumbs: [{ id: "group", title: "Group", resolvedPath: BASE_PATH, description: null }],
      previous: { id: "guide", title: "Entry title", description: "Entry description" }, next: null,
    });
    expect(result).not.toHaveProperty("navigationTree");
    if (result.type === "page") {
      expect(result.breadcrumbs[0]).not.toHaveProperty("children");
      expect(result.previous).not.toHaveProperty("entry");
    }
    expect(setCacheScope).toHaveBeenCalledWith({
      tags: [CACHE_TAGS.cmsNavigation(DOCS_SLUG), CACHE_TAGS.cmsRedirect(DOCS_SLUG)], ttl: CMS_DATA_CACHE_TTL,
    });
  });

  test.skipIf(!LOCALE)("derives fallback links from the default locale tree", async () => {
    tree.mockImplementation(({ locale }) => locale === DEFAULT_LOCALE ? [NODE] : [GROUP]);
    const result = await resolveCurrentDocsPage({ slugParts: ["guide"], locale: LOCALE! });
    expect(result).toMatchObject({ type: "page", isFallback: true });
    expect(ancestors).toHaveBeenCalledWith({ nodeId: NODE.id, nodes: [NODE] });
  });

  test("a warm isolate answers the same slug from memory, per locale", async () => {
    await resolveCurrentDocsPage({ slugParts: ["guide"], locale: DEFAULT_LOCALE });
    await resolveCurrentDocsPage({ slugParts: ["guide"], locale: DEFAULT_LOCALE });
    expect(setCacheScope).toHaveBeenCalledOnce();

    await resolveCurrentDocsPage({ slugParts: ["other"], locale: DEFAULT_LOCALE });
    expect(setCacheScope).toHaveBeenCalledTimes(2);

    clearNavigationMemos();
    await resolveCurrentDocsPage({ slugParts: ["guide"], locale: DEFAULT_LOCALE });
    expect(setCacheScope).toHaveBeenCalledTimes(3);
  });

  test("preserves renamed paths without trying to derive links", async () => {
    redirect.mockResolvedValue({ toPath: NODE.resolvedPath, statusCode: 301 });
    expect(await resolveCurrentDocsPage({ slugParts: ["old"], locale: DEFAULT_LOCALE })).toEqual({
      type: "redirect", path: NODE.resolvedPath, permanent: true,
    });
    expect(ancestors).not.toHaveBeenCalled();
  });
});
