import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { hiddenFromMcp } from "@xsaas/saas-server/runtime/operation/openapi-extensions.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { forgotPasswordSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";

export const forgotPasswordContract = {
  forgotPassword: publicOperation({
    serverAction: "forgot-password",
    auth: "none",
    rateLimit: "FORGOT_PASSWORD",
    errorDescriptions: {
      INPUT_PARSE_ERROR: "The input is invalid or the required Turnstile challenge is missing or invalid. Complete the challenge and try again.",
    },
    operationId: "forgotPassword",
    method: "POST",
    path: "/auth/forgot-password",
    inputStructure: "compact",
    tags: [API_TAGS.account],
    summary: "Request a password reset email",
    description: "Requests native password recovery and sends a localized reset email when the address belongs to an active account. Native authentication owns the expiring recovery proof. Complete the Turnstile challenge when enabled. No login session or bearer credential is required. Returns the same success response for unknown and suspended accounts without sending email to them.",
    successStatus: 200,
    successDescription: "The recovery request completed; this does not disclose whether an account exists or an email was sent.",
    spec: (operation) => ({ ...operation, ...hiddenFromMcp() }),
    input: forgotPasswordSchema,
    output: successSchema,
  }),
};
