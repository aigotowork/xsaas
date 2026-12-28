import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import {
  CMS_STATUS_FILTER_ALL,
  cmsStatusFilterTuple,
} from "@xsaas/saas-server/modules/cms/model/index.ts";
import { requiredString, z } from "@xsaas/saas-server/contracts/validation.ts";

const cmsTagStatusOrAllSchema = z.enum(cmsStatusFilterTuple);

export const getCmsTagByIdParamsSchema = requiredString();

export const getCmsEntriesByTagIdParamsSchema = z.object({
  tagId: requiredString(),
  status: cmsTagStatusOrAllSchema.prefault(CMS_STATUS_FILTER_ALL),
});

// Tags follow a canonical + translations model: the DEFAULT_LOCALE row is the
// canonical tag that entries link to (the junction stores its id); other-locale
// rows share the same `slug` and only translate `name`/`description`.
export const createCmsTagParamsSchema = z.object({
  name: requiredString(),
  slug: requiredString(),
  description: z.string().optional(),
  color: z.string().optional(),
  createdBy: requiredString(),
});

export const updateCmsTagParamsSchema = z.object({
  id: requiredString(),
  name: requiredString().optional(),
  slug: requiredString().optional(),
  description: z.string().optional(),
  color: z.string().optional(),
});

export const deleteCmsTagParamsSchema = requiredString();

export const createCmsTagTranslationParamsSchema = z.object({
  slug: requiredString(),
  // Both feed a tag row insert, so validate against the full locale catalog here — the canonical write
  // boundary — rather than casting raw strings downstream. Use LOCALES (not ENABLED_LOCALES) so a valid
  // source/target isn't rejected when i18n is off.
  sourceLocale: z.enum(LOCALES),
  targetLocale: z.enum(LOCALES),
  createdBy: requiredString(),
  // AI-translate the seeded copy by default; opt out for a verbatim copy.
  autoTranslate: z.boolean().prefault(true),
});

export const getCmsTagLocaleSiblingsParamsSchema = requiredString();
