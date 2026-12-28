/** @aiPurpose Bound local setup transport inputs; the existing CLI remains the authority for target rules. */
import { z, requiredString } from "../validation.ts";

const WIZARD_FIELD_MAX_LENGTH = 1024;
export const SETUP_WIZARD_PASSWORD_MAX_LENGTH = 8192;

export const setupWizardTargetSchema = z.object({
  project: requiredString().max(WIZARD_FIELD_MAX_LENGTH),
  domain: requiredString().max(WIZARD_FIELD_MAX_LENGTH),
  repo: requiredString().max(WIZARD_FIELD_MAX_LENGTH),
  email: requiredString().max(WIZARD_FIELD_MAX_LENGTH),
  adminEmail: requiredString().max(WIZARD_FIELD_MAX_LENGTH),
  stripe: z.boolean(),
});

export type SetupWizardTargetInput = z.infer<typeof setupWizardTargetSchema>;
