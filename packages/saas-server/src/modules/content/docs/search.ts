import "server-only";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { DocsSearchResult, DocsReader } from "./contracts";
import { hasPrefixMatch, tokenizeIndexQuery, tokenizeIndexText } from "@xsaas/saas-server/modules/cms/search/index.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import type { ContentConfig, ContentService, ContentSummary } from "../contracts";
import type { ContentCmsGateway, ContentFiles } from "../ports";

const DEFAULT_DOCS_SEARCH_LIMIT = 8;
const FILE_SEARCH_BATCH_SIZE = 8;
const FILE_SEARCH_SNIPPET_LENGTH = 180;

export function createDocsSearch({ content, config: contentConfig, cmsEnabled: CMS_ENABLED, cms, files, searchRoutes: searchDocsRoutes }: {
  content: ContentService; config: ContentConfig; cmsEnabled: boolean; cms: ContentCmsGateway; files: ContentFiles;
  searchRoutes(input: { query: string; limit: number; locale: Locale }): Promise<(DocsSearchResult & { isStrongMatch: boolean })[]>;
}): DocsReader["search"] {
  return searchDocs;

  async function searchDocs({ query, limit = DEFAULT_DOCS_SEARCH_LIMIT, locale }: {
    query: string; limit?: number; locale: Locale;
  }): Promise<DocsSearchResult[]> {
    const tokens = tokenizeIndexQuery(query);
    if (tokens.length === 0) {
      return [];
    }
    const [routes, collection] = await Promise.all([
      searchDocsRoutes({ query, limit, locale }), content.listCollection({ collection: "docs", locale }),
    ]);
    if (collection.kind === "failure") {
      throw new Error("Docs search source unavailable");
    }
    const items = collection.kind === "ready" ? collection.items.filter((item) => isSearchable({ item, locale })) : [];
    const cmsSource = CMS_ENABLED && contentConfig.collections.docs.enabled
      && contentConfig.collections.docs.sources.some((source) => source.kind === "cms");
    const [cmsMatches, fileMatches] = await Promise.all([
      cmsSource ? cms.searchDocs({ query, limit, locale }) : Promise.resolve([]),
      mapInBatches({ items: items.filter((item) => item.facts.candidate.source.kind === "mdx"),
        batchSize: FILE_SEARCH_BATCH_SIZE, fn: (item) => searchFile({ item, tokens, locale }) }),
    ]);
    const allowedCmsPaths = new Set(items.filter((item) => item.facts.candidate.source.kind === "cms")
      .flatMap((item) => item.facts.route.state === "served" ? [item.facts.route.key.pathname] : []));
    const strong = routes.filter((item) => item.isStrongMatch);
    const weak = routes.filter((item) => !item.isStrongMatch);
    const merged = [...strong, ...fileMatches.flatMap((item) => item ? [item] : []),
      ...cmsMatches.filter((item) => allowedCmsPaths.has(item.resolvedPath)), ...weak];
    return merged.filter((item, index) => merged.findIndex((other) => other.resolvedPath === item.resolvedPath) === index)
      .slice(0, limit).map(({ entryId, title, slug, seoDescription, resolvedPath, snippet }) =>
        ({ entryId, title, slug, seoDescription, resolvedPath, snippet }));
  }

  function isSearchable({ item, locale }: { item: ContentSummary; locale: Locale }): boolean {
    const { facts } = item;
    return item.discovery.search !== "disabled" && facts.publication.state === "published" && facts.access === "public"
      && facts.route.state === "served" && facts.route.rendition === "real" && facts.route.key.locale === locale;
  }

  async function searchFile({ item, tokens, locale }: { item: ContentSummary; tokens: string[]; locale: Locale }): Promise<DocsSearchResult | null> {
    const { facts } = item;
    if (facts.route.state !== "served") {
      return null;
    }
    let text = `${facts.title} ${facts.description ?? ""}`;
    let body = facts.description ?? facts.title;
    if (item.discovery.search === "body") {
      const result = await content.readByPath({ collection: "docs", pathname: facts.route.key.pathname, locale });
      if (result.kind !== "found" || result.value.body?.format !== "mdx") {
        throw new Error("Docs search body unavailable");
      }
      const shard = await files.readText({ token: result.value.body.token, locale });
      if (!shard) {
        throw new Error("Docs search text unavailable");
      }
      body = shard.searchText;
      text += ` ${body}`;
    }
    const indexed = tokenizeIndexText(text);
    if (!tokens.every((queryToken) => hasPrefixMatch({ tokens: indexed, queryToken }))) {
      return null;
    }
    return { entryId: JSON.stringify(facts.candidate), title: facts.title,
      slug: facts.route.key.pathname.split("/").at(-1) ?? "", seoDescription: facts.description ?? null,
      resolvedPath: facts.route.key.pathname, snippet: body.slice(0, FILE_SEARCH_SNIPPET_LENGTH) || facts.title };
  }

}
