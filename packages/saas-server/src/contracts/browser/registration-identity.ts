import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { forgotPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";
import { signUpSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/signup.schema.ts";

export const registrationIdentityContract = {
  signUp: browserOperation({ operationId: "signUp", serverAction: "identity", auth: "none", rateLimit: "SIGN_UP", input: signUpSchema,
    output: type<{ success: true; verificationRequired: true; preferredLocale: Locale }>() }),
  sendVerification: browserOperation({ operationId: "sendVerification", serverAction: "identity", auth: "none", rateLimit: "EMAIL", input: forgotPasswordSchema.optional(), output: successSchema }),
};
