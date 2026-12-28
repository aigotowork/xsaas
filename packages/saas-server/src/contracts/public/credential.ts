import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { credentialSchema } from "@xsaas/saas-server/modules/api/schemas/credential.schema.ts";
export const credentialContract = {
  getCredential: publicOperation({
    serverAction: false,
    operationId: "getCredential",
    tags: [API_TAGS.account],
    summary: "Describe the calling credential",
    description: "Returns what the credential making this request is: how it was issued, whether it acts " +
      "for the whole account or for one team, the id of that team when it has one, and the " +
      "scopes in force. Call this first when a request is refused, to see what this credential " +
      "may actually do — the scopes listed are the ones enforced, which can be narrower than the " +
      "set the credential was issued with. Requires no scope, so it answers whatever the caller " +
      "holds; it reports only the caller's own grant and never the account behind it, so the " +
      "team is an id and nothing more. Use getTeam for the team name and slug, and getMe for the " +
      "account profile, which a team-scoped API key cannot reach. Scopes are an upper bound; each operation " +
      "still checks the owner's current business permissions. API Key authentication is blocked when the API Key " +
      "feature is disabled; OAuth callers remain able to inspect their own grant.",
    errorDescriptions: {
      NOT_AUTHORIZED: "The credential is missing, invalid, expired, revoked, or API Key authentication is disabled. Use an OAuth credential or ask an operator to enable the feature.",
      SERVICE_UNAVAILABLE: "API Key feature state or authoritative credential state could not be read. Retry when the service is available.",
    },
    scope: null,
    audience: "any",
    method: "GET",
    path: "/credential",
    successStatus: 200,
    successDescription: "The calling credential.",
    input: z.object({}),
    output: credentialSchema,
  })
};
