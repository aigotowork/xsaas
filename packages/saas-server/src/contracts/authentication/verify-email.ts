/** @aiPurpose Declare email verification once for HTTP, generated Actions and API consumers. */
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { hiddenFromMcp } from "@xsaas/saas-server/runtime/operation/openapi-extensions.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { verifyEmailSchema } from "@xsaas/saas-server/modules/identity/schemas/authentication/verify-email.schema.ts";

/** @aiPurpose Describe verification authorized by an email token without a login or bearer credential.
 * @aiUsage Bind with implement and keep the operation hidden from MCP. */
export const verifyEmailContract = {
  verifyEmail: publicOperation({
    serverAction: "verify-email",
    auth: "none",
    rateLimit: "EMAIL",
    errorDescriptions: {
      NOT_FOUND: "The verification proof is invalid or expired, or its account no longer exists. Request a new verification link.",
      FORBIDDEN: "The account is suspended. Contact support before trying to verify its email.",
    },
    operationId: "verifyEmail",
    method: "POST",
    path: "/auth/verify-email",
    inputStructure: "compact",
    tags: [API_TAGS.account],
    summary: "Verify an account email address",
    description: "Verifies the account using native authentication proof from its verification email and preserves immutable first-verification facts. No login session or bearer credential is required. Returns whether verification completed; HTTP and browser Action adapters deliver any native session cookies to the caller.",
    successStatus: 200,
    successDescription: "The email was verified and any native session cookies were delivered through the invoking transport.",
    spec: (operation) => ({ ...operation, ...hiddenFromMcp() }),
    input: verifyEmailSchema,
    output: successSchema,
  }),
};
