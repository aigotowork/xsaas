/** @aiPurpose Declare password recovery once for oRPC HTTP binding, OpenAPI and generated consumers. */
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { hiddenFromMcp } from "@xsaas/saas-server/runtime/operation/openapi-extensions.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { resetPasswordInputSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";

/** @aiPurpose Describe email-token authorization independently of the bearer-scoped API contracts.
 * @aiUsage Bind with implement; include in public document generation without exposing password recovery as an MCP tool. */
export const authenticationContract = {
  resetPassword: publicOperation({
    serverAction: "authentication",
    auth: "none",
    rateLimit: "RESET_PASSWORD",
    errorDescriptions: {
      NOT_FOUND: "The reset token is invalid or already used, or its account no longer exists. Request a new reset link.",
      PRECONDITION_FAILED: "The reset token has expired. Request a new reset link.",
      FORBIDDEN: "The account is suspended. Contact support before trying to reset its password.",
    },
    operationId: "resetPassword",
    method: "POST",
    path: "/auth/reset-password",
    inputStructure: "compact",
    tags: [API_TAGS.account],
    summary: "Reset an account password",
    description: "Replaces the account password using a valid token from its password-reset email, then consumes that token. No login session or bearer credential is required. Returns whether the reset completed.",
    successStatus: 200,
    successDescription: "The password was changed and its reset token was consumed.",
    spec: (operation) => ({ ...operation, ...hiddenFromMcp() }),
    input: resetPasswordInputSchema,
    output: successSchema,
  }),
};
