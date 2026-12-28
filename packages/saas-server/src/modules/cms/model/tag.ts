import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { CmsEntry } from "./entry";

export interface CmsTag {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  color: string | null;
  locale: Locale;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  updateCounter: number | null;
}

export type CmsTagWithCount = CmsTag & { entryCount: number };
export type CmsTaggedEntry = Pick<CmsEntry, "id" | "title" | "slug" | "collection" | "status" | "createdAt" | "updatedAt">;

export type CmsTagLocaleSibling = Pick<CmsTag, "id" | "locale" | "name">;

