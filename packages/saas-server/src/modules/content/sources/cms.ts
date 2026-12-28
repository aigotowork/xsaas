/** @aiPurpose Read bounded CMS source bases and project source-neutral publication facts. */
import "server-only";

import { blogAuthorDetailMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { SEO_SOURCE_PAGE_SIZE } from "@xsaas/app/config/constants/seo.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES, isKnownLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { PageFacts, SourceReadState } from "@xsaas/saas-server/modules/seo/pages/contracts.ts";
import { getAuthorRouteParam } from "@xsaas/saas-server/modules/content/blog/author-route.ts";
import { localizeEntryTags } from "@xsaas/saas-server/modules/cms/tags.ts";
import { hydrateCmsNavigationPaths, getCmsNavigationConfig } from "@xsaas/saas-server/modules/cms/navigation/index.ts";

import { isContentPathAllowed } from "../configuration";
import { retainContentData, selectContentBudgetState, type ContentBudget } from "./budget";
import type { CmsContentBasis, CmsContentEntry, CmsContentNavigationItem, ContentCollection, ContentRead, ContentSourceConfig, ContentSummary } from "../contracts";
import type { ContentCmsGateway, ContentSourceReader } from "../ports";

/** @aiPurpose Create a budgeted CMS adapter. @aiUsage Supply the native gateway and deployment capability. */
export function createCmsContentSource({ gateway, enabled: CMS_ENABLED }: { gateway: ContentCmsGateway; enabled: boolean }): ContentSourceReader {
  return { collect: collectCmsSource, read: readCmsContent };

  async function collectCmsSource({ collection, source, audience, budget }: {
    collection: ContentCollection; source: ContentSourceConfig; audience: "public" | "admin"; budget: ContentBudget;
  }): Promise<{ items: ContentSummary[]; groups: PageFacts[]; state: SourceReadState; basis?: CmsContentBasis }> {
    if (!CMS_ENABLED) {
      return { items: [], groups: [], state: { sourceId: source.id, state: "configuration-error", failureCode: "configuration-conflict" } };
    }
    try {
      let navigation: CmsContentNavigationItem[] = [];
      if (collection === "docs") {
        navigation = await readCmsNavigation({ budget, gateway });
        if (!retainContentData({ budget, value: navigation })) {
          return { items: [], groups: [], state: selectContentBudgetState({ budget, sourceId: source.id }) };
        }
      }
      const rows = await readCmsPages({ budget, readPage: (page) => gateway.listEntries({ collection, ...page }) });
      if (!retainContentData({ budget, value: null })) {
        return { items: [], groups: [], state: selectContentBudgetState({ budget, sourceId: source.id }) };
      }
      const paths = collectCmsEntryPaths({ rows, navigation });
      const groupAnchors = new Map<string, string>();
      const tagLabels = collection === "blog" ? await (await import("./cms-tags")).readCmsTagLabels({ budget, gateway }) : new Map();
      const authorLabels = new Map(await Promise.all(ENABLED_LOCALES.map(async (locale) => {
        const t = await getMessages({ locale, module: blogAuthorDetailMessages });
        return [locale, t.unknownAuthor()] as const;
      })));
      for (const row of rows) {
        if (!groupAnchors.has(row.slug) || row.locale === DEFAULT_LOCALE) {
          groupAnchors.set(row.slug, row.id);
        }
      }
      const items = rows.flatMap((entry) => {
        const summary = projectCmsSummary({ entry, collection, source, audience, paths, groupAnchors, tagLabels, authorLabels });
        return summary && retainContentData({ budget, value: summary, candidates: 1 }) ? [summary] : [];
      });
      const groups = collection === "docs" ? navigation.flatMap((node) => cmsGroupFacts({ node, source, items })) : [];
      return { items, groups, basis: { entries: rows, navigation }, state: selectContentBudgetState({ budget, sourceId: source.id }) };
    } catch {
      return { items: [], groups: [], state: { sourceId: source.id, state: "failed", failureCode: "unavailable" } };
    }
  }

  async function readCmsContent({ summary, collection }: { summary: ContentSummary; collection: ContentCollection }): Promise<ContentRead | null> {
    if (!CMS_ENABLED || summary.facts.publication.state !== "published") {
      return null;
    }
    const body = await gateway.readPublishedBody({ id: summary.facts.candidate.source.recordId, collection, locale: summary.facts.candidate.contentLocale });
    return body ? { ...summary, group: [], body: { format: "html", html: body.html }, headings: body.headings, markdown: body.markdown } : null;
  }

}

function collectCmsEntryPaths({ rows, navigation }: {
  rows: readonly CmsContentEntry[]; navigation: readonly CmsContentNavigationItem[];
}): Map<string, string> {
  const paths = new Map<string, string>();
  const anchors = new Map(rows.map((entry) => [entry.id, entry]));
  for (const node of navigation) {
    const anchor = node.entryId ? anchors.get(node.entryId) : undefined;
    if (anchor && node.resolvedPath) {
      paths.set(anchor.slug, node.resolvedPath);
    }
  }
  return paths;
}

async function readCmsNavigation({ budget, gateway }: { budget: ContentBudget; gateway: ContentCmsGateway }): Promise<CmsContentNavigationItem[]> {
  const navigation = await readCmsPages({ budget, readPage: (page) => gateway.listNavigation(page) });
  return hydrateCmsNavigationPaths({ items: navigation, basePath: getCmsNavigationConfig("docs").basePath });
}

async function readCmsPages<Row extends { id: string }>({ budget, readPage }: {
  budget: ContentBudget; readPage: (page: { afterId: string | undefined; limit: number }) => Promise<Row[]>;
}): Promise<Row[]> {
  const rows: Row[] = [];
  let cursor: string | undefined;
  while (budget.now() < budget.deadlineAt && !budget.diagnostic) {
    const batch = await readPage({ afterId: cursor, limit: SEO_SOURCE_PAGE_SIZE });
    if (!retainContentData({ budget, value: batch })) {
      break;
    }
    rows.push(...batch);
    if (batch.length < SEO_SOURCE_PAGE_SIZE) {
      break;
    }
    cursor = batch.at(-1)?.id;
  }
  return rows;
}

function projectCmsSummary({ entry, collection, source, audience, paths, groupAnchors, tagLabels, authorLabels }: {
  entry: CmsContentEntry; collection: ContentCollection; source: ContentSourceConfig; audience: "public" | "admin";
  paths: ReadonlyMap<string, string>; groupAnchors: ReadonlyMap<string, string>;
  tagLabels: Parameters<typeof localizeEntryTags>[0]["labels"]; authorLabels: ReadonlyMap<Locale, string>;
}): ContentSummary | null {
  if (!isKnownLocale(entry.locale) || !ENABLED_LOCALES.includes(entry.locale) || (audience === "public" && entry.status !== "published")) {
    return null;
  }
  const pathname = collection === "blog" ? `/blog/${entry.slug}` : paths.get(entry.slug);
  return {
    facts: projectCmsEntryFacts({ entry, locale: entry.locale, source, collection, pathname, groupAnchor: groupAnchors.get(entry.slug) }),
    article: collection === "blog" ? projectCmsArticle({ entry, locale: entry.locale, tagLabels, unknownAuthor: authorLabels.get(entry.locale) }) : undefined,
    discovery: { markdown: "complete", search: "body", llms: "include" },
  };
}

function projectCmsEntryFacts({ entry, locale, source, collection, pathname, groupAnchor }: {
  entry: CmsContentEntry; locale: Locale; source: ContentSourceConfig; collection: ContentCollection;
  pathname: string | undefined; groupAnchor: string | undefined;
}): PageFacts {
  const mapped = entry.status === "published" && pathname && isContentPathAllowed({ collection, source, pathname });
  return {
    candidate: { source: { kind: "cms", sourceId: source.id, recordId: entry.id }, contentLocale: locale },
    translationGroupId: JSON.stringify([source.id, collection, groupAnchor]), collection,
    kind: collection === "blog" ? "article" : "docs-article",
    publication: entry.status === "scheduled" && entry.publishedAt
      ? { state: "scheduled", scheduledAt: entry.publishedAt.toISOString() }
      : { state: entry.status === "scheduled" ? "draft" : entry.status },
    access: "public",
    route: mapped ? { state: "served", key: { pathname, locale }, contentLocale: locale, rendition: "real" } : { state: "unmapped" },
    title: entry.title, description: entry.seoDescription ?? undefined,
    image: entry.featuredImageUrl ? { url: entry.featuredImageUrl, alt: entry.featuredImage?.alt ?? entry.title } : undefined,
    publishedAt: entry.status === "published" ? entry.publishedAt?.toISOString() : undefined,
    contentPresence: "unknown", markdown: mapped ? { pathname: `${pathname}.md` } : undefined, seo: {},
  };
}

function projectCmsArticle({ entry, locale, tagLabels, unknownAuthor }: {
  entry: CmsContentEntry; locale: Locale; tagLabels: Parameters<typeof localizeEntryTags>[0]["labels"]; unknownAuthor: string | undefined;
}): ContentSummary["article"] {
  const author = entry.createdByUser;
  return {
    authors: author ? [{ id: author.id, name: [author.firstName, author.lastName].filter(Boolean).join(" ") || unknownAuthor || "", routeParam: getAuthorRouteParam(author), avatar: author.avatar ?? undefined }] : [],
    tags: localizeEntryTags({ tags: entry.tags, locale, labels: tagLabels }).map(({ tag }) => ({ id: tag.id, slug: tag.slug, label: tag.name, description: tag.description ?? undefined })),
  };
}

/** @aiPurpose Expose real published group translations without fabricating article prose. @aiUsage Project hydrated navigation within the source partition. */
export function cmsGroupFacts({ node, source }: { node: CmsContentNavigationItem; source: ContentSourceConfig; items?: readonly ContentSummary[] }): PageFacts[] {
  if (node.nodeType !== "group" || !node.resolvedPath || !isContentPathAllowed({ collection: "docs", source, pathname: node.resolvedPath })) {
    return [];
  }
  const pathname = node.resolvedPath;
  return ENABLED_LOCALES.filter((locale) => locale === DEFAULT_LOCALE || !!node.titleTranslations?.[locale]?.trim()).map((locale) => ({
    candidate: { source: { kind: "cms", sourceId: source.id, recordId: `group:${node.id}` }, contentLocale: locale },
    translationGroupId: JSON.stringify([source.id, "group", node.id]), collection: "docs", kind: "docs-group", publication: { state: "published" }, access: "public",
    route: { state: "served", key: { pathname, locale }, contentLocale: locale, rendition: "real" },
    title: locale === DEFAULT_LOCALE ? node.title : node.titleTranslations?.[locale] ?? node.title,
    contentPresence: "empty",
    seo: {},
  }));
}
