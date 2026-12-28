/** @aiPurpose Bound explanation-only content tied to an exact published definition and locale. */
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { CATALOG_COLLECTIONS } from "@xsaas/saas-server/modules/billing/catalog-content/contracts.ts";
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import { trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";

const SUMMARY_MAX_LENGTH = 300;
const DESCRIPTION_MAX_LENGTH = 3000;
const USAGE_NOTE_MAX_LENGTH = 600;
const MAX_USAGE_NOTES = 8;

/** @aiPurpose Validate prose without accepting rule or provider fields. @aiUsage Build-time content registry. */
export const catalogContentSchema = z.strictObject({
  collection: z.enum(CATALOG_COLLECTIONS),
  ...definitionRefSchema.shape,
  locale: z.enum(LOCALES),
  summary: trimmedString({ min: 1, max: SUMMARY_MAX_LENGTH }),
  description: trimmedString({ min: 1, max: DESCRIPTION_MAX_LENGTH }),
  usageNotes: z.array(trimmedString({ min: 1, max: USAGE_NOTE_MAX_LENGTH })).max(MAX_USAGE_NOTES),
});

export type CatalogContent = z.output<typeof catalogContentSchema>;
