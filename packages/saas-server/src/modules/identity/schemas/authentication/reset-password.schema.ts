/** @aiPurpose Share password-reset inputs while keeping password confirmation in the form contract. */
import { maxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { tokenField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { newPasswordSchema, PASSWORD_MAX_LENGTH } from "./password.schema.ts";

/** @aiPurpose Define the shared password-reset command.
 * @aiUsage Reuse across entrypoints; the form adds password confirmation to this schema. */
export const resetPasswordInputSchema = z.object({
  token: tokenField(),
  password: newPasswordSchema,
});

const resetPasswordFieldsSchema = resetPasswordInputSchema.extend({
  // Only ever compared with `password`; bounded so the comparison cannot be handed a huge string.
  confirmPassword: maxString(PASSWORD_MAX_LENGTH),
});
const resetPasswordComparisonSchema = resetPasswordFieldsSchema.pick({ password: true, confirmPassword: true });

export const resetPasswordSchema = resetPasswordFieldsSchema.refine((data) => data.password === data.confirmPassword, { error: validationKey("passwordsDoNotMatch"), path: ["confirmPassword"], when: (payload) => resetPasswordComparisonSchema.safeParse(payload.value).success });

export type ResetPasswordSchema = z.output<typeof resetPasswordSchema>;
export type ResetPasswordInput = z.output<typeof resetPasswordInputSchema>;
