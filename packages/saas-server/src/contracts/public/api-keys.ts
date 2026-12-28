import { publicOperation } from "@xsaas/saas-server/contracts/public-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_TAGS } from "@xsaas/saas-server/contracts/openapi-metadata.ts";
import { apiKeyIdParamSchema, apiKeyListSchema, apiKeySchema, createdApiKeySchema, listApiKeysQuerySchema, updateApiKeyScopesBodySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";
import { successSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";
import { createApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";
export const apiKeyContract = {
  listApiKeys: publicOperation({
    serverAction: false,
    operationId: "listApiKeys",
    tags: [API_TAGS.apiKeys],
    summary: "List API keys",
    description: "Lists the caller's account API keys, or a team's keys when `teamId` is given (which " +
      "requires the `manage_api_keys` permission on that team). Revoked and expired keys are never listed, " +
      "and no response can ever contain a key's secret. " +
      "Authorized OAuth callers can still list keys while the API Key feature is disabled; API Key authentication is blocked. " +
      "Account-level: a team-scoped API key is refused with 403.",
    errorDescriptions: {
      NOT_AUTHORIZED: "The credential is missing, invalid, expired, revoked, or API Key authentication is disabled. Authorized OAuth callers can still list existing keys while the feature is disabled.",
      SERVICE_UNAVAILABLE: "API Key feature state or authoritative credential state could not be read. Retry when the service is available.",
    },
    scope: "api-keys:read",
    audience: "account",
    method: "GET",
    path: "/api-keys",
    successStatus: 200,
    successDescription: "The matching API keys.",
    input: z.object({ query: listApiKeysQuerySchema }),
    output: apiKeyListSchema,
  }),
  createApiKey: publicOperation({
    serverAction: "api-keys",
    operationId: "createApiKey",
    tags: [API_TAGS.apiKeys],
    summary: "Create an API key",
    description: "Creates an API key for the caller, or for a team when `teamId` is given. The scopes " +
      "requested must be a subset of the calling credential's own scopes. A key created with a " +
      "`teamId` cannot hold a scope this API marks account-only; the refusal names the rejected " +
      "scopes, so ask for an account key instead when you need those. The owner and team audience cannot be changed after creation. The `secret` in the " +
      "response is returned exactly once and is not recoverable afterwards. " +
      "When the calling API Key expires, the child must also have an expiry no later than its parent's. " +
      "The API Key feature must be enabled, including for OAuth callers. " +
      "Account-level: a team-scoped API key is refused with 403.",
    errorDescriptions: {
      PRECONDITION_FAILED: "The API Key feature is disabled, the live-key limit was reached, or the child key would outlive its parent. The detail identifies the reason; enable the feature, revoke an unused key, or choose a child expiry no later than the parent's.",
      SERVICE_UNAVAILABLE: "API Key feature state or authoritative credential state could not be read. No key is issued while the required state is unavailable.",
    },
    scope: "api-keys:write",
    audience: "account",
    sessionAuth: "verified",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    method: "POST",
    path: "/api-keys",
    successStatus: 201,
    successDescription: "The created key and its one-time secret.",
    input: z.object({ body: createApiKeySchema }),
    output: createdApiKeySchema,
  }),
  updateApiKey: publicOperation({
    serverAction: "api-keys",
    operationId: "updateApiKey",
    tags: [API_TAGS.apiKeys],
    summary: "Update an API key's scopes",
    description: "Replaces the scopes granted to an API key; the list is not merged with the key's current " +
      "scopes, so send the full set you want it to end up with. The new scopes must be a subset " +
      "of the calling credential's own scopes. Requests authenticated after the change commits use the new scopes; " +
      "requests already in flight may finish. The owner and team audience stay fixed, and no secret is returned. " +
      "The API Key feature must be enabled, including for OAuth callers. Keys belonging to another account, and revoked keys, answer " +
      "404 so key ids cannot be probed. " +
      "Account-level: a team-scoped API key is refused with 403.",
    errorDescriptions: {
      PRECONDITION_FAILED: "The API Key feature is disabled. Ask an operator to enable it before updating scopes.",
      SERVICE_UNAVAILABLE: "API Key feature state or authoritative credential state could not be read. Retry when the service is available.",
    },
    scope: "api-keys:write",
    audience: "account",
    sessionAuth: "verified",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    method: "PATCH",
    path: "/api-keys/{keyId}",
    successStatus: 200,
    successDescription: "The updated key.",
    input: z.object({ params: apiKeyIdParamSchema, body: updateApiKeyScopesBodySchema }),
    output: apiKeySchema,
  }),
  revokeApiKey: publicOperation({
    serverAction: "api-keys",
    operationId: "revokeApiKey",
    tags: [API_TAGS.apiKeys],
    summary: "Revoke an API key",
    description: "Revokes an API key, including the key making the call. Requests authenticated after revocation commits are refused; " +
      "requests already in flight may finish. No secret is returned. Authorized OAuth callers can still revoke keys " +
      "while the API Key feature is disabled; API Key authentication is blocked. Keys belonging to " +
      "another account answer 404 so key ids cannot be probed. " +
      "Account-level: a team-scoped API key is refused with 403.",
    errorDescriptions: {
      NOT_AUTHORIZED: "The credential is missing, invalid, expired, revoked, or API Key authentication is disabled. Authorized OAuth callers can still revoke existing keys while the feature is disabled.",
      SERVICE_UNAVAILABLE: "API Key feature state or authoritative credential state could not be read. Retry when the service is available.",
    },
    scope: "api-keys:write",
    audience: "account",
    sessionAuth: "verified",
    rateLimit: "SETTINGS",
    rateLimitKey: "user",
    method: "DELETE",
    path: "/api-keys/{keyId}",
    successStatus: 200,
    successDescription: "The key was revoked.",
    input: z.object({ params: apiKeyIdParamSchema }),
    output: successSchema,
  })
};
