import { emailString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { captchaSchema } from "./captcha.schema.ts";

export const forgotPasswordSchema = z.object({
  // Matches the central `INVALID_EMAIL_MESSAGE` default exactly; drop the inline
  // override so it falls back to the keyed `Validation.invalidEmail` message.
  email: emailString(),
  captchaToken: captchaSchema,
});

export type ForgotPasswordInput = z.output<typeof forgotPasswordSchema>;
