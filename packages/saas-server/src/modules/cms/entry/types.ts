import type { GetCmsCollectionResult, CmsEntryStatus, CmsStatusFilter, TranslatableEntryField } from "@xsaas/saas-server/modules/cms/model/index.ts";

import type { JSONContent } from "@tiptap/core";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";

import type { CollectionsUnion } from "@xsaas/app/config/cms-collections.ts";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";

import type {
  createCmsEntryParamsSchema,
  createCmsEntryTranslationParamsSchema,
  deleteCmsEntryParamsSchema,
  getCmsCollectionCountParamsSchema,
  getCmsCollectionParamsSchema,
  getCmsEntryByIdParamsSchema,
  getCmsEntryBySlugParamsSchema,
  getEntryLocalesForSlugsParamsSchema,
  getEntryLocalesParamsSchema,
  updateCmsEntryParamsSchema,
} from "@xsaas/saas-server/modules/cms/entry/schemas.ts";

export type GetCmsCollectionParams<T extends CollectionsUnion> = Omit<
  z.output<typeof getCmsCollectionParamsSchema>,
  "collectionSlug" | "status" | "locale" | "allLocales"
> & {
  collectionSlug: T;
  status?: CmsStatusFilter;
  locale?: Locale;
  // See schemas.ts `cmsAllLocalesSchema` — opts an admin-only caller out of
  // locale filtering. Public callers must omit this (defaults to false).
  allLocales?: boolean;
};

export type GetCmsCollectionCountParams<T extends CollectionsUnion> = Omit<
  z.output<typeof getCmsCollectionCountParamsSchema>,
  "locale" | "allLocales"
> & {
  collectionSlug: T;
  locale?: Locale;
  allLocales?: boolean;
};

export type GetCmsEntryByIdParams = z.output<typeof getCmsEntryByIdParamsSchema>;

export type GetCmsEntryBySlugParams<T extends CollectionsUnion> = Omit<
  z.output<typeof getCmsEntryBySlugParamsSchema>,
  "collectionSlug" | "status" | "locale"
> & {
  collectionSlug: T;
  status?: CmsStatusFilter;
  locale?: Locale;
};

export type CreateCmsEntryParams<T extends CollectionsUnion> =
  z.output<typeof createCmsEntryParamsSchema> & {
    collectionSlug: T;
    content: JSONContent;
  };

export type UpdateCmsEntryParams = z.output<typeof updateCmsEntryParamsSchema> & {
  content?: JSONContent;
};

export type DeleteCmsEntryParams = z.output<typeof deleteCmsEntryParamsSchema>;

export type CreateCmsEntryTranslationParams = Omit<
  z.output<typeof createCmsEntryTranslationParamsSchema>,
  "collectionSlug" | "autoTranslate"
> & {
  collectionSlug: CollectionsUnion;
  // Optional for callers (defaults to true in the schema); schema.parse fills it in.
  autoTranslate?: boolean;
};

export type GetEntryLocalesParams = z.output<typeof getEntryLocalesParamsSchema>;

export type GetEntryLocalesForSlugsParams = z.output<
  typeof getEntryLocalesForSlugsParamsSchema
>;

// A single locale row in a (collection, slug) translation group, used by the
// editor locale switcher to link to (or offer to create) each locale.
export interface CmsEntryLocaleSibling {
  id: string;
  locale: Locale;
  status: CmsEntryStatus;
  // Whether this locale row's content has drifted from the source since it was
  // translated, and which fields specifically — powers the editor's stale badge and
  // banner. The source (default-locale) row is always isStale: false.
  isStale: boolean;
  staleFields: TranslatableEntryField[];
}

export type GetCmsEntryBySlugResult = GetCmsCollectionResult;
