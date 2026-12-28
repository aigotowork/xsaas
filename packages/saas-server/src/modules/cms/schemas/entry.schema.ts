import { collectionSchema } from "@xsaas/app/config/cms-collections.ts";
import { CMS_ENTRY_STATUS } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { cmsEntryStatusTuple, cmsStatusFilterTuple } from "@xsaas/saas-server/modules/cms/model/index.ts";
import { CMS_MAX_TAGS_PER_ENTRY, CMS_SEO_DESCRIPTION_MAX_LENGTH, CMS_TITLE_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { coerceDate, maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { cmsTranslationTargetFields } from "@xsaas/saas-server/modules/cms/schemas/translation.schema.ts";
import { idField, slugField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const cmsEntryStatusSchema = z.enum(cmsEntryStatusTuple);

export const baseCmsEntrySchema = z.object({
  title: trimmedString({
    min: 1,
    max: CMS_TITLE_MAX_LENGTH,
    minMessage: validationKey("titleRequired"),
  }),
  slug: slugField(validationKey("slugRequired")),
  // Rich editor document; its size is bounded by the collection's own field rules, not here.
  content: z.any(),
  // Falls back to the central keyed `maxLength` default; the max is still encoded via
  // `maxString`, so the rendered message keeps the field-specific number.
  seoDescription: (maxString(CMS_SEO_DESCRIPTION_MAX_LENGTH)).optional(),
  status: cmsEntryStatusSchema.prefault(CMS_ENTRY_STATUS.DRAFT),
  publishedAt: coerceDate().optional(),
  tagIds: (z.array(idField()).max(CMS_MAX_TAGS_PER_ENTRY)).optional(),
  featuredImageId: (idField().nullable()).optional(),
});

type CmsEntryScheduleFields = {
  status?: string;
  publishedAt?: Date | string | number;
};

// Refine the supplied schema directly so its input, defaults, and output remain authoritative.
function withStatusPublishedAtValidation<T extends z.ZodType<CmsEntryScheduleFields>>(schema: T) {
  return schema.refine((entry) => {
    if (entry.publishedAt && new Date(entry.publishedAt) > new Date()) {
      return entry.status === CMS_ENTRY_STATUS.SCHEDULED;
    }
    return true;
  }, {
    error: validationKey("scheduledStatusRequiresFutureDate"),
    path: ["status"],
  }).refine((entry) => {
    if (entry.status === CMS_ENTRY_STATUS.SCHEDULED) {
      return Boolean(entry.publishedAt && new Date(entry.publishedAt) > new Date());
    }
    return true;
  }, {
    error: validationKey("scheduledRequiresFuturePublishDate"),
    path: ["publishedAt"],
  });
}

export function withPublishedAtLifecycleValidation<T extends z.ZodType<CmsEntryScheduleFields>>(schema: T) {
  return withStatusPublishedAtValidation(schema).transform((entry) => {
    if (entry.status === CMS_ENTRY_STATUS.PUBLISHED && !entry.publishedAt) {
      return { ...entry, publishedAt: new Date() };
    }
    return entry;
  });
}

export const cmsEntryFormSchema = withStatusPublishedAtValidation(
  z.object({
    ...baseCmsEntrySchema.shape,
    fields: (z.record(maxString(SLUG_MAX_LENGTH), z.any())).optional(),
  })
);

export const createCmsEntrySchema = withStatusPublishedAtValidation(
  z.object({
    ...baseCmsEntrySchema.shape,
    collection: collectionSchema,
    fields: z.record(maxString(SLUG_MAX_LENGTH), z.any()),
  })
);

export const updateCmsEntrySchema = withStatusPublishedAtValidation(
  z.object({
    title: baseCmsEntrySchema.shape.title.optional(),
    slug: baseCmsEntrySchema.shape.slug.optional(),
    content: baseCmsEntrySchema.shape.content.optional(),
    seoDescription: baseCmsEntrySchema.shape.seoDescription.optional(),
    status: cmsEntryStatusSchema.optional(),
    publishedAt: coerceDate().optional(),
    tagIds: baseCmsEntrySchema.shape.tagIds.optional(),
    featuredImageId: baseCmsEntrySchema.shape.featuredImageId.optional(),
    fields: (z.record(maxString(SLUG_MAX_LENGTH), z.any())).optional(),
    id: idField(),
  })
);
export type CmsEntryFormInput = z.input<typeof cmsEntryFormSchema>;
export type CmsEntryFormData = z.output<typeof cmsEntryFormSchema>;

export const listCmsEntriesSchema = z.object({
  collection: collectionSchema,
  status: z.enum(cmsStatusFilterTuple).prefault("all"),
  limit: z.number().prefault(20),
  offset: z.number().prefault(0),
});

export const cmsEntryIdSchema = z.object({ id: idField() });

export const cmsCollectionWorkspaceSchema = z.object({ collection: collectionSchema });
export const cmsEntryEditorSchema = cmsCollectionWorkspaceSchema.extend(cmsEntryIdSchema.shape);
export type CmsCollectionWorkspaceInput = z.infer<typeof cmsCollectionWorkspaceSchema>;
export type CmsEntryEditorInput = z.infer<typeof cmsEntryEditorSchema>;

// Distinct from cmsEntryIdSchema: these actions surface the id in an admin error toast,
// so the id carries its own required message.
export const requiredCmsEntryIdSchema = z.object({
  id: idField(validationKey("required")),
});

export const createCmsEntryTranslationActionSchema = z.object({
  collection: collectionSchema,
  slug: slugField(validationKey("slugRequired")),
  ...cmsTranslationTargetFields,
});
