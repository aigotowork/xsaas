import { emailString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { newPasswordSchema } from "./password.schema.ts";

export const signInSchema = z.object({
  // Matches the central `INVALID_EMAIL_MESSAGE` default exactly; drop the inline
  // override so it falls back to the keyed `Validation.invalidEmail` message.
  email: emailString(),
  password: newPasswordSchema,
});

export type SignInSchema = z.output<typeof signInSchema>;
