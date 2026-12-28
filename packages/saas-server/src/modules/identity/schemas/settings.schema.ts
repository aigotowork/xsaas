import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "@xsaas/app/config/constants.ts";
import { trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts";

export const userSettingsSchema = z.object({
  // Custom messages restated the generic length rules; dropped so they fall back
  // to the central keyed `Validation.minLength` / `Validation.maxLength` defaults.
  firstName: trimmedString({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH }),
  lastName: trimmedString({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH }),
});

export type UserSettingsSchema = z.output<typeof userSettingsSchema>;
