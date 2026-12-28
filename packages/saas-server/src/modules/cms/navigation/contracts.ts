import type { CmsCollectionListItem, CmsNavigationRedirect, CmsStatusFilter, CmsIconBodyByKey, CmsNavigationNodeType } from "@xsaas/saas-server/modules/cms/model/index.ts";
import type { CmsNavigationKey } from "@xsaas/app/config/cms-collections.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsNavigationTreeNode, CmsNavigationTreeResult } from "./cms-navigation-tree-query";
export interface GetCmsNavigationTreeParams {
  navigationKey: CmsNavigationKey;
  status?: CmsStatusFilter;
  // Locale whose entry rows populate `node.entry`. Defaults to DEFAULT_LOCALE so existing callers
  // (sitemap, llms.txt) resolve the English entry unchanged; the docs render path passes the active
  // locale for the translated row.
  locale?: Locale;
}

export interface CmsNavigationFlatNode {
  id: string;
  parentId: string | null;
  nodeType: CmsNavigationNodeType;
  title: string;
  // Per-locale `title` overrides (non-default locales only); null/empty = untranslated.
  titleTranslations?: Partial<Record<Locale, string>> | null;
  // Icon key only. The body is fetched or parsed and pinned server-side, so a client cannot write
  // markup.
  icon?: string | null;
  // CSS colour for the icon; null keeps `currentColor`. Plain data, so no lookup is needed.
  iconColor?: string | null;
  entryId: string | null;
  slugSegment: string | null;
  sortOrder: number;
}

/**
 * What a client sends to save a tree: the row fields, plus the uploaded document behind a `custom:`
 * key. `iconSvg` is transport, not a column — it stops here, so no stored-row reader sees a field
 * the table does not hold. See `iconSvg` in `cms-navigation.schema.ts` for when a client sends it.
 */
export interface CmsNavigationSaveNode extends CmsNavigationFlatNode {
  iconSvg?: string | null;
}

export interface SaveCmsNavigationTreeParams {
  navigationKey: CmsNavigationKey;
  items: CmsNavigationSaveNode[];
}

export interface CmsNavigationReader {
  getCmsNavigationTree(input: GetCmsNavigationTreeParams): Promise<CmsNavigationTreeNode[]>;
  getCmsNavigationIconBodies(input: GetCmsNavigationTreeParams): Promise<CmsIconBodyByKey>;
  getCmsNavigationRedirectByPath(input: { navigationKey: CmsNavigationKey; path: string }): Promise<CmsNavigationRedirect | null>;
  getCmsNavigationRootPath(input: { navigationKey: CmsNavigationKey }): Promise<string | null>;
  getFreshCmsNavigationTree(input: { navigationKey: CmsNavigationKey; status: CmsStatusFilter }): Promise<CmsNavigationTreeResult>;
  getFreshCmsNavigationLivePageCount(input: { navigationKey: CmsNavigationKey }): Promise<number>;
}
export interface CmsNavigationWithEntries {
  tree: CmsNavigationTreeResult;
  entries: CmsCollectionListItem[];
}

/** @aiPurpose Read navigation editing data with one fresh collection read. @aiUsage Trusted admitted administration callers reuse the same entries for the tree and entry choices. */
export interface CmsNavigationAdminReader {
  getFreshCmsNavigationWithEntries(input: { navigationKey: CmsNavigationKey; status: CmsStatusFilter }): Promise<CmsNavigationWithEntries>;
}
export interface CmsNavigationWriter { saveCmsNavigationTree(input: SaveCmsNavigationTreeParams): Promise<CmsNavigationTreeResult>; }
export interface CmsNavigationService extends CmsNavigationReader, CmsNavigationWriter {}
