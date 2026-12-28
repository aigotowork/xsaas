import { CMS_ENTRY_STATUS, cmsStatusFilterTuple } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import {
  baseCmsEntrySchema,
  cmsEntryStatusSchema,
  withPublishedAtLifecycleValidation,
} from "@xsaas/saas-server/modules/cms/schemas/entry.schema.ts";

import { CMS_MAX_SLUGS_PER_LOOKUP, ID_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField, slugField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

// Repository params, not request bodies — but this is the canonical write boundary, so its
// strings are bounded like every caller-supplied one rather than trusting the layer above.
const collectionSlugField = maxString(SLUG_MAX_LENGTH);

const cmsEntryStatusOrAllSchema = z.enum(cmsStatusFilterTuple);

// Translations of an entry share (collection, slug) and differ by locale. Defaulting to DEFAULT_LOCALE
// keeps existing callers on the canonical row. Validate against LOCALES (not
// ENABLED_LOCALES) so a valid catalog locale isn't rejected when i18n is off, while still rejecting garbage strings.
const cmsEntryLocaleSchema = z.enum(LOCALES).prefault(DEFAULT_LOCALE);

// Internal-only: the source-hash snapshot the mutation stamps onto a translation
// row (never sent by the entry form). Nullable so a row can be cleared back to "no
// baseline". See SourceContentHashes in the CMS model.
const sourceContentHashesSchema = (z.object({
    title: maxString(ID_MAX_LENGTH),
    seoDescription: maxString(ID_MAX_LENGTH),
    content: maxString(ID_MAX_LENGTH),
  })).nullable();

const cmsIncludeRelationsSchema = (z.object({
  createdByUser: z.boolean().optional(),
  media: z.boolean().optional(),
  tags: z.boolean().optional(),
})).optional();

// `allLocales: true` drops the locale `where` clause so the admin listing sees
// every locale's rows (e.g. a new translated DRAFT); public callers of `getCmsCollection`/
// `getCmsCollectionCount` omit it and stay locale-filtered by default.
const cmsAllLocalesSchema = z.boolean().prefault(false);

export const getCmsCollectionParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  status: cmsEntryStatusOrAllSchema.prefault(CMS_ENTRY_STATUS.PUBLISHED),
  includeRelations: cmsIncludeRelationsSchema,
  limit: (z.number().min(1)).optional(),
  offset: (z.number().min(0)).optional(),
  locale: cmsEntryLocaleSchema,
  allLocales: cmsAllLocalesSchema,
});

export const getCmsCollectionCountParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  status: cmsEntryStatusOrAllSchema.prefault(CMS_ENTRY_STATUS.PUBLISHED),
  locale: cmsEntryLocaleSchema,
  allLocales: cmsAllLocalesSchema,
});

export const getCmsEntryByIdParamsSchema = z.object({
  id: idField(),
  includeRelations: cmsIncludeRelationsSchema,
});

export const getCmsEntryBySlugParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  slug: slugField(),
  status: cmsEntryStatusOrAllSchema.prefault(CMS_ENTRY_STATUS.PUBLISHED),
  includeRelations: cmsIncludeRelationsSchema,
  locale: cmsEntryLocaleSchema,
});

export const getEntryLocalesParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  slug: slugField(),
});

export const getEntryLocalesForSlugsParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  slugs: z.array(slugField()).max(CMS_MAX_SLUGS_PER_LOOKUP),
  // No default: an admin read wants every status, and a public read only the published rows.
  status: cmsEntryStatusOrAllSchema,
});

const cmsEntryBaseSchema = z.object({
  ...baseCmsEntrySchema.shape,
  fields: z.unknown(),
  status: cmsEntryStatusSchema.prefault(CMS_ENTRY_STATUS.DRAFT),
});

export const createCmsEntryParamsSchema = withPublishedAtLifecycleValidation(
  z.object({
    ...cmsEntryBaseSchema.shape,
    collectionSlug: collectionSlugField,
    createdBy: idField(),
  })
);

export const updateCmsEntryParamsSchema = withPublishedAtLifecycleValidation(
  z.object({
    title: cmsEntryBaseSchema.shape.title.optional(),
    slug: cmsEntryBaseSchema.shape.slug.optional(),
    content: cmsEntryBaseSchema.shape.content.optional(),
    seoDescription: cmsEntryBaseSchema.shape.seoDescription.optional(),
    status: cmsEntryStatusSchema.optional(),
    publishedAt: cmsEntryBaseSchema.shape.publishedAt.optional(),
    tagIds: cmsEntryBaseSchema.shape.tagIds.optional(),
    featuredImageId: cmsEntryBaseSchema.shape.featuredImageId.optional(),
    fields: z.unknown().optional(),
    sourceContentHashes: sourceContentHashesSchema.optional(),
    id: idField(),
  })
);

export const deleteCmsEntryParamsSchema = z.object({
  id: idField(),
});

export const createCmsEntryTranslationParamsSchema = z.object({
  collectionSlug: collectionSlugField,
  slug: slugField(),
  // Both feed a row insert, so validate against the full locale catalog here —
  // the canonical write boundary — rather than trusting callers. Use LOCALES (not
  // ENABLED_LOCALES) so a valid source/target isn't rejected when i18n is off.
  sourceLocale: z.enum(LOCALES),
  targetLocale: z.enum(LOCALES),
  createdBy: idField(),
  // AI-translate the seeded copy by default; opt out for a verbatim copy.
  autoTranslate: z.boolean().prefault(true),
});

export const getCmsEntryVersionsParamsSchema = idField();

export const deleteCmsEntryVersionParamsSchema = z.object({
  entryId: idField(),
  versionId: idField(),
});

export const revertCmsEntryToVersionParamsSchema = z.object({
  entryId: idField(),
  versionId: idField(),
});
