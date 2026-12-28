import "server-only";

import { clientDocsPageMessages } from "@xsaas/app/generated/i18n/messages.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { DOCS_BASE_PATH } from "@xsaas/saas-server/modules/cms/navigation/index.ts";
import { absoluteLocalizedUrl } from "@xsaas/i18n/absolute-localized-url.ts";
import { buildPageGraph, ORGANIZATION_SCHEMA_ID, pageSchemaId, SOFTWARE_SCHEMA_ID, WEBSITE_SCHEMA_ID, type BreadcrumbTrailItem } from "./json-ld";

interface DocsGraphOptions {
  locale: Locale;
  /** Locale-agnostic pathname of the documentation page. */
  pathname: string;
  name: string;
  description: string;
  /** Crumbs between the docs root and this page; the root and this page are added here. */
  trail?: readonly BreadcrumbTrailItem[];
  rootPathname?: string;
}

interface DocsArticleGraphOptions extends DocsGraphOptions {
  /** Headings of the rendered body, in order. */
  sections?: readonly string[];
  /** Plain-text rendering of this page, for an agent that should not have to scrape the HTML. */
  markdownUrl?: string;
}

/** A page a section links to, as the section itself lists it. */
interface DocsCollectionItem {
  /** Locale-agnostic pathname of the linked page. */
  pathname: string;
  name: string;
  description?: string;
}

interface DocsCollectionGraphOptions extends DocsGraphOptions {
  /** Pages of this section, in the order the page lists them. */
  items?: readonly DocsCollectionItem[];
}

function docsTrail({
  rootName,
  trail,
  rootPathname,
}: {
  rootName: string;
  trail: readonly BreadcrumbTrailItem[];
  rootPathname: string;
}): BreadcrumbTrailItem[] {
  return [
    { pathname: rootPathname, name: rootName },
    ...trail,
  ];
}

/**
 * `TechArticle` rather than `Article`: schema.org's type for documentation, what answer engines read.
 */
export async function buildDocsArticleGraph({
  locale,
  pathname,
  name,
  description,
  trail = [],
  rootPathname = DOCS_BASE_PATH,
  sections = [],
  markdownUrl,
}: DocsArticleGraphOptions) {
  const t = await getMessages({ locale, module: clientDocsPageMessages });
  const url = absoluteLocalizedUrl({ pathname, locale });
  const articleId = `${url}#article`;

  return buildPageGraph({
    locale,
    pathname,
    name,
    description,
    trail: docsTrail({ rootName: t.docs(), trail, rootPathname }),
    mainEntity: { "@id": articleId },
    nodes: [
      {
        "@type": "TechArticle",
        "@id": articleId,
        headline: name,
        description,
        url,
        inLanguage: locale,
        mainEntityOfPage: { "@id": pageSchemaId(url) },
        isPartOf: { "@id": WEBSITE_SCHEMA_ID },
        publisher: { "@id": ORGANIZATION_SCHEMA_ID },
        about: { "@id": SOFTWARE_SCHEMA_ID },
        ...(sections.length > 0 && { articleSection: [...sections] }),
        ...(markdownUrl && {
          encoding: {
            "@type": "MediaObject",
            encodingFormat: "text/markdown",
            contentUrl: markdownUrl,
          },
        }),
      },
    ],
  });
}

/**
 * Takes the same trail as `buildDocsArticleGraph` — crumbs below the docs root — so a route builds one.
 */
export async function buildDocsCollectionGraph({
  locale,
  pathname,
  name,
  description,
  trail = [],
  rootPathname = DOCS_BASE_PATH,
  items = [],
}: DocsCollectionGraphOptions) {
  const t = await getMessages({ locale, module: clientDocsPageMessages });

  return buildPageGraph({
    locale,
    pathname,
    name,
    description,
    pageTypes: ["CollectionPage"],
    trail: docsTrail({ rootName: t.docs(), trail, rootPathname }),
    ...(items.length > 0 && {
      mainEntity: {
        "@type": "ItemList",
        name: t.groupListName({ group: name }),
        numberOfItems: items.length,
        itemListElement: items.map((item, index) => ({
          "@type": "ListItem",
          position: index + 1,
          name: item.name,
          url: absoluteLocalizedUrl({ pathname: item.pathname, locale }),
          ...(item.description && { description: item.description }),
        })),
      },
    }),
  });
}
