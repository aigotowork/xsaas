import "server-only";
import { implement } from "@orpc/server";
import { apiKeyContract } from "@xsaas/saas-server/contracts/public/api-keys.ts";
import { toIsoString, toNullableIsoString } from "@xsaas/saas-server/runtime/utils/formatting/iso-timestamp.ts";
import { isPublicApiKey, type ApiKeyService, type ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { apiKeySchema } from "@xsaas/saas-server/modules/api/schemas/api-keys.schema.ts";
// Typed against the documented schema, so the payload and the OpenAPI document cannot drift.
function toApiKeyDto(key: ApiKeySummary): z.output<typeof apiKeySchema> {
  if (!isPublicApiKey(key)) {
    throw new Error("Public API key response contains scopes outside the public catalog.");
  }

  return {
    id: key.id,
    name: key.name,
    keyPrefix: key.keyPrefix,
    last4: key.last4,
    scopes: key.scopes,
    teamId: key.teamId,
    createdAt: toIsoString(key.createdAt),
    lastUsedAt: toNullableIsoString(key.lastUsedAt),
    expiresAt: toNullableIsoString(key.expiresAt),
  };
}
const apiKeyImplementation = implement(apiKeyContract).$context<{ operation: OperationContext; keys: ApiKeyService }>().use(operationMiddleware);
export const apiKeyRouter = apiKeyImplementation.router({
  listApiKeys: apiKeyImplementation.listApiKeys.handler(async ({ input: request, context }) => {
    const { teamId } = request.query;
    const keys = teamId ? await context.keys.listTeamApiKeys({ teamId }) : await context.keys.listUserApiKeys();
    return keys.map(toApiKeyDto);
  }),
  createApiKey: apiKeyImplementation.createApiKey.handler(async ({ input: request, context }) => {
    const created = await context.keys.createApiKeyFromInput(request.body);
    return { key: toApiKeyDto(created.key), secret: created.secret };
  }),
  updateApiKey: apiKeyImplementation.updateApiKey.handler(async ({ input: request, context }) => {
    const { keyId } = request.params;
    const { scopes } = request.body;
    return toApiKeyDto(await context.keys.updateApiKeyScopes({ keyId, scopes }));
  }),
  revokeApiKey: apiKeyImplementation.revokeApiKey.handler(async ({ input: request, context }) => {
    return await context.keys.revokeApiKey({ keyId: request.params.keyId });
  })
});
