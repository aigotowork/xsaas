import { NAME_MAX_LENGTH, NAME_MIN_LENGTH } from "@xsaas/app/config/constants.ts";
import { emailString, trimmedString, z } from "@xsaas/saas-server/contracts/validation.ts"
import { captchaSchema } from "./captcha.schema.ts";
import { newPasswordSchema } from "./password.schema.ts";
import { referralCodeSchema } from "../../../promotion/schemas/referral.schema.ts";

export const signUpSchema = z.object({
  email: emailString(),
  firstName: trimmedString({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH }),
  lastName: trimmedString({ min: NAME_MIN_LENGTH, max: NAME_MAX_LENGTH }),
  password: newPasswordSchema,
  captchaToken: captchaSchema,
  referralCode: referralCodeSchema,
})

export type SignUpSchema = z.output<typeof signUpSchema>
