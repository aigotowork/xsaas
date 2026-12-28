import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { apiKeyIdField, apiKeyScopesField } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";
import { teamIdField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { isoDateSchema, nullableIsoDateSchema } from "@xsaas/saas-server/modules/api/schemas/common.schema.ts";

/** `GET /api-keys`: personal keys by default, a team's keys when `teamId` is given. */
// Request-side input; the handler reads the parsed value off the validator, so no exported type.
export const listApiKeysQuerySchema = z.object({
  teamId: teamIdField().optional(),
});

/** The `:keyId` path parameter both key-scoped routes validate. */
export const apiKeyIdParamSchema = z.object({
  keyId: apiKeyIdField(),
});

/** `PATCH /api-keys/{keyId}` body: the path already carries the id, so only scopes travel here. */
export const updateApiKeyScopesBodySchema = z.object({
  scopes: apiKeyScopesField,
});

export const apiKeySchema = z.object({
  id: z.string(),
  name: z.string(),
  keyPrefix: z.string(),
  last4: z.string(),
  scopes: z.array(z.enum(API_SCOPE_NAMES)),
  teamId: z.string().nullable(),
  createdAt: isoDateSchema,
  lastUsedAt: nullableIsoDateSchema,
  expiresAt: nullableIsoDateSchema,
});

export const apiKeyListSchema = z.array(apiKeySchema);

export const createdApiKeySchema = z.object({
  key: apiKeySchema,
  // Returned exactly once, at creation; no endpoint can ever show it again.
  secret: z.string(),
});
