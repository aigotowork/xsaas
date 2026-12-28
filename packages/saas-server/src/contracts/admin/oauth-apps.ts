import { adminOperation } from "@xsaas/saas-server/contracts/admin-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { ADMIN_API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { adminListOAuthAppsQuerySchema, adminOAuthAppClientIdParamSchema, adminOAuthAppListSchema, adminOAuthAppSchema, adminSetOAuthAppVerifiedSchema } from "@xsaas/saas-server/modules/api/schemas/admin.schema.ts";
export const adminOAuthAppContract = {
  adminListOAuthApps: adminOperation({
    operationId: "adminListOAuthApps",
    serverAction: false,
    tags: [ADMIN_API_TAGS.oauthApps],
    summary: "List registered OAuth apps",
    description: "Lists every OAuth client registered against this deployment, newest first, including " +
      "self-registered DCR clients. `isVerified` decides the consent scope tier a client may " +
      "request: unverified clients are clamped to a reduced set of scopes.",
    scope: "admin:read",
    method: "GET",
    path: "/oauth-apps",
    successStatus: 200,
    successDescription: "A page of OAuth apps.",
    input: z.object({ query: adminListOAuthAppsQuerySchema }),
    output: adminOAuthAppListSchema,
  }),
  adminSetOAuthAppVerified: adminOperation({
    operationId: "adminSetOAuthAppVerified",
    serverAction: false,
    tags: [ADMIN_API_TAGS.oauthApps],
    summary: "Verify or unverify an OAuth app",
    description: "Marks a registered OAuth client as verified or removes that mark. Verifying lifts the " +
      "anti-phishing scope ceiling applied to self-registered clients, and opts an expiring DCR " +
      "registration into renewal. Unverifying re-applies the ceiling to future consent requests; " +
      "it does not revoke grants a user has already approved.",
    scope: "admin:write",
    method: "PUT",
    path: "/oauth-apps/{clientId}/verification",
    successStatus: 200,
    successDescription: "The updated OAuth app.",
    input: z.object({ params: adminOAuthAppClientIdParamSchema, body: adminSetOAuthAppVerifiedSchema }),
    output: adminOAuthAppSchema,
  })
};
