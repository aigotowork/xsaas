import { CMS_MEDIA_ALT_MAX_LENGTH, SEARCH_QUERY_MAX_LENGTH, SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString, minMaxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

// Admin media browser: a generous page size, since the grid renders thumbnails.
export const listCmsMediaSchema = z.object({
  page: (z.number().min(1)).prefault(1),
  limit: (z.number().min(1).max(100)).prefault(20),
});

// The entry-form picker is a modal with a search box and a tighter page cap.
export const listCmsMediaForPickerSchema = z.object({
  page: (z.number().min(1)).prefault(1),
  limit: (z.number().min(1).max(50)).prefault(20),
  search: (maxString(SEARCH_QUERY_MAX_LENGTH)).optional(),
});

export const cmsMediaIdSchema = z.object({
  mediaId: idField(),
});

export const cmsMediaBucketKeySchema = z.object({
  // An R2 object key; R2 caps keys at 1024 bytes, well above any key this app writes.
  bucketKey: maxString(SLUG_MAX_LENGTH),
});

export const updateCmsMediaSchema = z.object({
  mediaId: idField(),
  alt: (maxString(CMS_MEDIA_ALT_MAX_LENGTH)).optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

export const uploadImageSchema = z.object({
  file: z.instanceof(File),
  collection: minMaxString({ min: 1, max: SLUG_MAX_LENGTH, minMessage: validationKey("slugRequired") }),
});
