/** @aiPurpose Share the bounded verification token command across browser and server entrypoints. */
import { z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { tokenField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

/** @aiPurpose Define the email proof required for verification.
 * @aiUsage Reuse for client validation and the email-verification operation contract. */
export const verifyEmailSchema = z.object({
  token: tokenField(validationKey("verificationTokenRequired")),
});

export type VerifyEmailInput = z.output<typeof verifyEmailSchema>;
