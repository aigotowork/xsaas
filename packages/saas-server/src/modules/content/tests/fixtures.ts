import { vi } from "vitest";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { SITE_NAME, SITE_URL } from "@xsaas/app/config/constants.ts";
import { createContentService } from "../service";
import { createSeoPageService, type SeoPageDependencies } from "@xsaas/saas-server/modules/seo/pages/index.ts";

import type { ContentDependencies, ContentCmsGateway, ContentFiles } from "../ports";
import type { ContentConfig, ContentInventory, ContentService } from "../contracts";
import { collectCodePageFacts } from "../sources/code";
import { collectBlogPageFacts } from "../blog/page-facts";

export function fileConfig(): ContentConfig {
  return { collections: {
    blog: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "files", kind: "mdx", root: "content/blog" }] },
    docs: { enabled: true, indexing: "allow", sitemap: "include", sources: [{ id: "guides", kind: "mdx", root: "content/docs", mount: "/docs/guides" }] },
  } };
}

export function emptyInventory(): ContentInventory {
  return {
    items: [], extraPages: [], sources: [], locators: [], diagnostics: [], cms: new Map(),
    configurationRevision: "test", contentRelease: "test", budget: { deadlineAt: Date.now() + 5000, bytes: 0, candidates: 0, now: Date.now },
  };
}

export function cmsGateway(overrides: Partial<ContentCmsGateway> = {}): ContentCmsGateway {
  return {
    listEntries: vi.fn(async () => []), listNavigation: vi.fn(async () => []), listTagLabels: vi.fn(async () => []),
    readPublishedBody: vi.fn(async () => null), findDocsRedirect: vi.fn(async () => null), searchDocs: vi.fn(async () => []),
    ...overrides,
  };
}

export function contentStub(overrides: Partial<ContentService> = {}): ContentService {
  return {
    listCollection: vi.fn<ContentService["listCollection"]>(async () => ({ kind: "ready", items: [], sources: [] })),
    readByPath: vi.fn<ContentService["readByPath"]>(async () => ({ kind: "not-found" })), readCollectionBasis: vi.fn(async () => emptyInventory()),
    collectPageFacts: vi.fn(async () => ({ pages: [], sources: [], locators: [], diagnostics: [], configurationRevision: "test", contentRelease: "test" })),
    ...overrides,
  };
}

export function contentDependencies(overrides: Partial<ContentDependencies> = {}): ContentDependencies {
  return {
    config: fileConfig(), cmsEnabled: false, now: Date.now, requireAdmin: vi.fn(async () => undefined),
    pageFacts: { collectCodePageFacts, collectBlogPageFacts },
    files: { manifest: { release: "test", entries: [], registries: {} }, readDiagnostics: vi.fn(async () => []), readText: vi.fn(async () => null) },
    cms: { collect: vi.fn(async () => { throw new Error("Unexpected CMS read"); }), read: vi.fn(async () => { throw new Error("Unexpected CMS body"); }) },
    ...overrides,
  };
}

export function seoDependencies(overrides: Partial<SeoPageDependencies> = {}): SeoPageDependencies {
  return {
    readContentFacts: contentStub().collectPageFacts, requireAdmin: vi.fn(async () => undefined), now: Date.now,
    settings: { siteName: SITE_NAME, siteUrl: SITE_URL, indexingEnabled: true, enabledLocales: ENABLED_LOCALES, defaultLocale: DEFAULT_LOCALE, collections: [] },
    readDefaultDescription: vi.fn(async () => "Site description"), ...overrides,
  };
}

export function compiledContent({ config, files }: { config: ContentConfig; files: ContentFiles }) {
  const content = createContentService(contentDependencies({ config, files }));
  const seo = createSeoPageService(seoDependencies({ readContentFacts: content.collectPageFacts }));
  return { content, seo };
}
