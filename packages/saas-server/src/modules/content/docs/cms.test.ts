import { beforeEach, describe, expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { SEO_DIRECTORY_DEADLINE_MS } from "@xsaas/app/config/constants/seo.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsNavigationItem } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { contentStub, cmsGateway, emptyInventory, fileConfig } from "../tests/fixtures";
import { assemblePageDirectory } from "@xsaas/saas-server/modules/seo/pages/index.ts";

const { readContentByPath, readContentCollectionBasis, getCmsNavigationRedirectByPath, readCollection } = vi.hoisted(() => ({
  readContentByPath: vi.fn(), readContentCollectionBasis: vi.fn(), getCmsNavigationRedirectByPath: vi.fn(), readCollection: vi.fn(),
}));
vi.mock("server-only", () => ({}));

const { createDocsReader } = await import("./service");
const gateway = cmsGateway({ findDocsRedirect: getCmsNavigationRedirectByPath });
const config = fileConfig();
config.collections.docs.sources = [{ id: "guides", kind: "cms", mount: "/docs" }];
const docs = createDocsReader({ content: contentStub({ readByPath: readContentByPath, readCollectionBasis: readContentCollectionBasis }), config, cmsEnabled: true, cms: gateway, search: vi.fn(async () => []) });
const resolveDocsRoute = docs.resolveRoute;
const readDocsNavigation = (locale: import("@xsaas/app/config/i18n/config.ts").Locale) => docs.readNavigation({ locale });
const [{ cmsGroupFacts, createCmsContentSource }, { buildCmsDocsNavigation }, { createCmsNavigationTreeReader }] = await Promise.all([
  import("../sources/cms"), import("./cms-navigation"), import("@xsaas/saas-server/modules/cms/index.ts"),
]);
// Compile real helpers/catalogs before timing the source read, matching the integration fixture.
await Promise.all([
  import("@xsaas/saas-server/modules/cms/entry/helpers.ts"),
  ...ENABLED_LOCALES.map((locale) => getTranslator({ locale, namespace: "Blog.AuthorDetail" })),
]);
const collectCmsSource = createCmsContentSource({ gateway, enabled: true }).collect;
const groupNode: CmsNavigationItem = {
  id: "section", navigationKey: "docs", parentId: null, nodeType: "group", title: "Section", titleTranslations: null,
  icon: null, iconBody: null, iconColor: null, entryId: null, slugSegment: "section", resolvedPath: "/docs/section",
  sortOrder: 0, createdAt: new Date(0), updatedAt: new Date(0), updateCounter: 0,
};
const source = { id: "guides", kind: "cms" as const, mount: "/docs" };

beforeEach(() => {
  vi.clearAllMocks();
  readContentByPath.mockResolvedValue({ kind: "not-found" });
  readContentCollectionBasis.mockResolvedValue({ ...emptyInventory(), cms: new Map(), extraPages: [] });
  getCmsNavigationRedirectByPath.mockResolvedValue(null);
});

describe("CMS Docs compatibility", () => {
  test("shares hydrated group and page paths across source facts, the reading basis and the existing tree reader", async () => {
    const group: CmsNavigationItem = {
      id: "group", navigationKey: "docs", parentId: null, nodeType: "group", title: "Getting Started", titleTranslations: null,
      icon: null, iconBody: null, iconColor: null, entryId: null, slugSegment: "getting-started", resolvedPath: null,
      sortOrder: 0, createdAt: new Date(0), updatedAt: new Date(0), updateCounter: 0,
    };
    const page: CmsNavigationItem = { ...group, id: "page", parentId: group.id, nodeType: "page", title: "Introduction", entryId: "entry", slugSegment: "introduction" };
    const entries = [{ seoDescription: null, publishedAt: null, id: "entry", collection: "docs", slug: "intro", title: "Introduction", status: "published" as const, locale: DEFAULT_LOCALE }];
    const findNavigation = vi.fn<typeof gateway.listNavigation>(async () => [page, group]);
    const findEntries = vi.fn<typeof gateway.listEntries>(async () => entries);
    gateway.listNavigation = findNavigation;
    gateway.listEntries = findEntries;
    readCollection.mockResolvedValue(entries);
    const result = await collectCmsSource({ collection: "docs", source, audience: "public",
      budget: { deadlineAt: Date.now() + SEO_DIRECTORY_DEADLINE_MS, now: Date.now, bytes: 0, candidates: 0 } });
    expect(result.state).toEqual({ sourceId: source.id, state: "complete" });
    expect(result.items[0]?.facts.route).toMatchObject({ state: "served", key: { pathname: "/docs/getting-started/introduction" } });
    expect(result.groups).toContainEqual(expect.objectContaining({ kind: "docs-group", route: expect.objectContaining({
      state: "served", key: { pathname: "/docs/getting-started", locale: DEFAULT_LOCALE },
    }) }));
    expect(result.groups).toHaveLength(1);
    const directory = assemblePageDirectory({ pages: [...result.items.map((item) => item.facts), ...result.groups],
      sources: [result.state], configurationRevision: "config", contentRelease: "release", collectedAt: new Date(0).toISOString(), audience: "public" });
    expect(directory).toMatchObject({ completeness: "complete", conflicts: [], diagnostics: [] });
    expect(directory.pages).toHaveLength(2);
    expect(result.basis).toBeDefined();
    const navigation = buildCmsDocsNavigation({ basis: result.basis!, items: result.items, source, locale: DEFAULT_LOCALE });
    expect(navigation.nodes[0]).toMatchObject({ title: group.title, resolvedPath: "/docs/getting-started",
      children: [{ resolvedPath: "/docs/getting-started/introduction" }] });
    expect(findNavigation).toHaveBeenCalledOnce();
    expect(findEntries).toHaveBeenCalledOnce();
    expect(findEntries).toHaveBeenCalledWith(expect.objectContaining({ collection: "docs", afterId: undefined }));
    expect(group.resolvedPath).toBeNull();

    const treeReader = createCmsNavigationTreeReader({ store: { readItems: async () => [page, group] }, entries: { getFreshCmsCollection: readCollection } });
    const tree = await treeReader.queryCmsNavigationTree({ navigationKey: "docs", status: CMS_ENTRY_STATUS.PUBLISHED,
      locale: DEFAULT_LOCALE, readCollection });
    expect(tree.nodes[0]).toMatchObject({ resolvedPath: navigation.nodes[0].resolvedPath,
      children: [{ resolvedPath: navigation.nodes[0].children[0].resolvedPath }] });
  });

  test("serves the root without redirecting when the CMS tree is empty", async () => {
    expect(await resolveDocsRoute({ pathname: "/docs", locale: DEFAULT_LOCALE })).toMatchObject({ kind: "root", navigation: { nodes: [] } });
  });

  test.each([301, 302, 307, 308])("preserves navigation redirect status %s through the content provider", async (status) => {
    getCmsNavigationRedirectByPath.mockResolvedValue({ toPath: "/docs/new", statusCode: status });
    expect(await resolveDocsRoute({ pathname: "/docs/old", locale: DEFAULT_LOCALE })).toEqual({ kind: "redirect", pathname: "/docs/new", status });
    expect(getCmsNavigationRedirectByPath).toHaveBeenCalledWith({ pathname: "/docs/old" });
  });

  test("refuses an invalid stored redirect status", async () => {
    getCmsNavigationRedirectByPath.mockResolvedValue({ toPath: "/docs/new", statusCode: 200 });
    expect(await resolveDocsRoute({ pathname: "/docs/old", locale: DEFAULT_LOCALE })).toEqual({ kind: "failure" });
  });

  test("reuses the shared published group facts without claiming linked children are group prose", async () => {
    const pages = cmsGroupFacts({ node: groupNode, source });
    readContentCollectionBasis.mockResolvedValue({ ...emptyInventory(), cms: new Map([[source.id, { entries: [], navigation: [groupNode] }]]), extraPages: pages });
    const result = await resolveDocsRoute({ pathname: "/docs/section", locale: DEFAULT_LOCALE });
    expect(result).toMatchObject({ kind: "page", value: { body: null, facts: { kind: "docs-group", contentPresence: "empty" },
      discovery: { markdown: "unsupported", search: "disabled", llms: "include" } } });
    if (result.kind === "page") {
      expect(result.value.markdown).toBeUndefined();
    }
  });

  test("does not publish blank group translations as real inventory candidates", () => {
    const node = { ...groupNode, titleTranslations: Object.fromEntries(ENABLED_LOCALES.map((locale) => [locale, "  "])) };
    const pages = cmsGroupFacts({ node, source });
    expect(pages).toHaveLength(1);
    expect(pages[0]).toMatchObject({ title: node.title, candidate: { contentLocale: DEFAULT_LOCALE },
      route: { state: "served", key: { locale: DEFAULT_LOCALE }, contentLocale: DEFAULT_LOCALE, rendition: "real" } });
  });

  test.skipIf(ENABLED_LOCALES.length < 2)("retains a genuine translated group as a real reading and inventory candidate", async () => {
    const locale = ENABLED_LOCALES.find((value) => value !== DEFAULT_LOCALE)!;
    const node = { ...groupNode, titleTranslations: { [DEFAULT_LOCALE]: "Unused default override", [locale]: "Translated section" } };
    const pages = cmsGroupFacts({ node, source });
    expect(pages).toHaveLength(2);
    expect(pages.find((page) => page.candidate.contentLocale === DEFAULT_LOCALE)?.title).toBe(node.title);
    const directory = assemblePageDirectory({ pages, sources: [{ sourceId: source.id, state: "complete" }],
      configurationRevision: "config", contentRelease: "release", collectedAt: new Date(0).toISOString(), audience: "public" });
    expect(directory).toMatchObject({ completeness: "complete", conflicts: [], diagnostics: [] });
    expect(directory.pages).toHaveLength(2);
    readContentCollectionBasis.mockResolvedValue({ ...emptyInventory(), cms: new Map([[source.id, { entries: [], navigation: [node] }]]), extraPages: pages });
    expect(await resolveDocsRoute({ pathname: "/docs/section", locale })).toMatchObject({ kind: "page", value: { facts: {
      title: node.titleTranslations[locale], contentPresence: "empty", candidate: { contentLocale: locale },
      route: { state: "served", key: { locale }, contentLocale: locale, rendition: "real" },
    } } });
    expect(readContentCollectionBasis).toHaveBeenCalledOnce();
    expect(readContentByPath).toHaveBeenCalledOnce();
  });

  test.skipIf(ENABLED_LOCALES.length < 2)("projects each missing group translation from one unchanged real basis only for the request", async () => {
    const pages = cmsGroupFacts({ node: groupNode, source });
    const basis = { ...emptyInventory(), cms: new Map([[source.id, { entries: [], navigation: [groupNode] }]]), extraPages: pages };
    const originalPages = structuredClone(pages);
    for (const locale of ENABLED_LOCALES.filter((value) => value !== DEFAULT_LOCALE)) {
      vi.clearAllMocks();
      readContentCollectionBasis.mockResolvedValue(basis);
      const result = await resolveDocsRoute({ pathname: "/docs/section", locale });
      expect(result).toMatchObject({ kind: "page", node: { title: groupNode.title }, value: { body: null, group: pages,
        discovery: { markdown: "unsupported", search: "disabled", llms: "include" }, facts: {
        candidate: pages[0].candidate, title: groupNode.title, contentPresence: "empty",
        route: { state: "served", key: { pathname: "/docs/section", locale }, contentLocale: DEFAULT_LOCALE,
          rendition: "fallback", fallbackTarget: { pathname: "/docs/section", locale: DEFAULT_LOCALE } },
      } } });
      expect(readContentCollectionBasis).toHaveBeenCalledOnce();
      expect(readContentByPath).toHaveBeenCalledTimes(2);
      expect(readContentByPath).toHaveBeenNthCalledWith(1, { collection: "docs", pathname: "/docs/section", locale, basis });
      expect(readContentByPath).toHaveBeenNthCalledWith(2, { collection: "docs", pathname: "/docs/section", locale: DEFAULT_LOCALE, basis });
      expect(getCmsNavigationRedirectByPath).not.toHaveBeenCalled();
      expect(basis.extraPages).toEqual(originalPages);
      const directory = assemblePageDirectory({ pages: basis.extraPages, sources: [{ sourceId: source.id, state: "complete" }],
        configurationRevision: "config", contentRelease: "release", collectedAt: new Date(0).toISOString(), audience: "public" });
      expect(directory).toMatchObject({ completeness: "complete", conflicts: [], diagnostics: [] });
      expect(directory.pages).toEqual(originalPages);
      expect(directory.pages).toHaveLength(1);
    }
  });

  test("filters draft rows out of the shared CMS basis before serializing navigation", async () => {
    const row = { id: "draft-node", parentId: null, sortOrder: 0, createdAt: new Date(), title: "Private draft title", nodeType: "page", resolvedPath: "/docs/draft", entryId: "draft", titleTranslations: null };
    readContentCollectionBasis.mockResolvedValue({ ...emptyInventory(), cms: new Map([["guides", {
      entries: [{ id: "draft", slug: "draft", locale: DEFAULT_LOCALE, status: "draft", title: "Private draft title" }], navigation: [row],
    }]]), extraPages: [] });
    expect((await readDocsNavigation(DEFAULT_LOCALE)).nodes).toEqual([]);
  });

  test("reports navigation failure locally so code reference links can still render", async () => {
    readContentCollectionBasis.mockRejectedValue(new Error("unavailable"));
    expect(await readDocsNavigation(DEFAULT_LOCALE)).toEqual({ nodes: [], iconBodyByKey: {}, state: "unavailable" });
    expect(await resolveDocsRoute({ pathname: "/docs/missing", locale: DEFAULT_LOCALE })).toEqual({ kind: "failure" });
  });
});
