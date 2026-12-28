import { CMS_COLOR_MAX_LENGTH, CMS_TAG_DESCRIPTION_MAX_LENGTH, CMS_TAG_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { maxString, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { cmsTranslationTargetFields } from "@xsaas/saas-server/modules/cms/schemas/translation.schema.ts";
import { idField, slugField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

const tagNameField = trimmedString({ min: 1, max: CMS_TAG_NAME_MAX_LENGTH, minMessage: validationKey("nameRequired") });
const tagDescriptionField = maxString(CMS_TAG_DESCRIPTION_MAX_LENGTH);
// A CSS color token, not free text.
const tagColorField = maxString(CMS_COLOR_MAX_LENGTH);

export const createCmsTagActionSchema = z.object({
  name: tagNameField,
  slug: slugField(validationKey("slugRequired")),
  description: tagDescriptionField.optional(),
  color: tagColorField.optional(),
});

export const updateCmsTagActionSchema = z.object({
  id: idField(),
  name: tagNameField.optional(),
  slug: (slugField(validationKey("slugRequired"))).optional(),
  description: tagDescriptionField.optional(),
  color: tagColorField.optional(),
});

export const cmsTagIdSchema = z.object({ id: idField() });

export const createCmsTagTranslationActionSchema = z.object({
  slug: slugField(validationKey("slugRequired")),
  ...cmsTranslationTargetFields,
});
