/** @aiPurpose Project safe localized Docs navigation from the already collected CMS basis. */
import { type Locale, DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";

import { isSafeIconMarkup, assembleNavigationTree } from "@xsaas/saas-server/modules/cms/navigation/index.ts";

import type { CmsIconBody } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { ContentSourceConfig, ContentSummary, CmsContentBasis, CmsContentEntry, CmsContentNavigationItem } from "../contracts";
import { isContentPathAllowed } from "../configuration";

import type { DocsNavigationNode } from "./contracts";

/** @aiPurpose Build readable localized navigation and safe icon bodies. @aiUsage Reuse the collected server basis and public summaries. */
export function buildCmsDocsNavigation({ basis, items, source, locale }: {
  basis: CmsContentBasis; items: readonly ContentSummary[]; source: ContentSourceConfig; locale: Locale;
}) {
  const entries = new Map(basis.entries.map((entry) => [entry.id, entry]));
  const published = new Map(items.filter((item) => item.facts.candidate.source.sourceId === source.id
    && item.facts.publication.state === "published" && item.facts.access === "public"
    && item.facts.route.state === "served" && item.facts.route.rendition === "real"
    && item.facts.route.key.locale === locale).map((item) => [item.facts.candidate.source.recordId, item]));
  const localizedEntries = new Map(basis.entries.filter((entry) => entry.locale === locale).map((entry) => [entry.slug, entry]));
  const iconBodyByKey: Record<string, CmsIconBody> = {};
  const nodeMap = new Map<string, CmsDocsNode>();
  const rows = [...basis.navigation].sort((left, right) => left.createdAt.getTime() - right.createdAt.getTime());
  for (const row of rows) {
    nodeMap.set(row.id, projectCmsDocsNode({ row, entries, localizedEntries, published, source, locale }));
    if (row.icon && row.iconBody && isSafeIconMarkup(row.iconBody.markup)) {
      iconBodyByKey[row.icon] = row.iconBody;
    }
  }
  return { nodes: prune(assembleNavigationTree(nodeMap)), iconBodyByKey };
}

function projectCmsDocsNode({ row, entries, localizedEntries, published, source, locale }: {
  row: CmsContentNavigationItem; entries: ReadonlyMap<string, CmsContentEntry>; localizedEntries: ReadonlyMap<string, CmsContentEntry>;
  published: ReadonlyMap<string, ContentSummary>; source: ContentSourceConfig; locale: Locale;
}): CmsDocsNode {
  const anchor = row.entryId ? entries.get(row.entryId) : undefined;
  const localized = anchor?.status === "published" ? localizedEntries.get(anchor.slug) : undefined;
  const summary = localized ? published.get(localized.id) : undefined;
  const allowed = !!row.resolvedPath && isContentPathAllowed({ collection: "docs", source, pathname: row.resolvedPath });
  const title = summary?.facts.title ?? (locale === DEFAULT_LOCALE ? row.title : row.titleTranslations?.[locale] ?? row.title);
  return {
    id: row.id, parentId: row.parentId, sortOrder: row.sortOrder, title, description: summary?.facts.description,
    resolvedPath: allowed && (row.nodeType === "group" || summary) ? row.resolvedPath : null,
    nodeType: row.nodeType, icon: row.icon, iconColor: row.iconColor, children: [],
    readable: row.nodeType === "group" || !!summary,
  };
}

function prune(nodes: CmsDocsNode[]): DocsNavigationNode[] {
  return nodes.flatMap((node) => {
    const children = prune(node.children);
    if (!node.readable) {
      return children;
    }
    return [{ id: node.id, title: node.title, description: node.description, resolvedPath: node.resolvedPath,
      nodeType: node.nodeType, icon: node.icon, iconColor: node.iconColor, children }];
  });
}

interface CmsDocsNode extends Omit<DocsNavigationNode, "children"> {
  parentId: string | null;
  sortOrder: number;
  children: CmsDocsNode[];
  readable: boolean;
}
