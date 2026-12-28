import type { JSONContent } from "@tiptap/core";
import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";

export interface CmsSearchResult {
  entryId: string;
  title: string;
  slug: string;
  seoDescription: string | null;
  resolvedPath: string;
  snippet: string;
}

export interface CmsSearchEntry {
  entryId: string;
  collection: CollectionsUnion;
  slug: string;
  title: string;
  seoDescription: string | null;
  content: JSONContent;
}

export type CmsSearchDocument = Omit<CmsSearchEntry, "content"> & { body: string };

export interface CmsSearchQuery {
  collectionSlug: CollectionsUnion;
  query: string;
  matchQuery: string;
  limit: number;
  locale: Locale;
}

export type CmsSearchRow = Omit<CmsSearchResult, "resolvedPath" | "snippet"> & {
  resolvedPath: string | null;
  snippet: string | null;
};
