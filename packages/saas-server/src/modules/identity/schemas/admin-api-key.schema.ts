import { API_KEY_MAX_EXPIRY_DAYS, API_KEY_NAME_MAX_LENGTH, API_SCOPE_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { encodeValidationMessage, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";
import { apiKeyIdField } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";

// `scopes` is deliberately bounded strings rather than a picklist. The internal catalog lives in
// `@/lib/api/admin-scopes`, which is `server-only`, and this schema is used by the admin panel's
// client form — picklisting it here would pull the catalog into a client bundle, which is exactly
// the leak this feature exists to prevent. `createAdminApiKey` refuses anything that is not an
// internal scope, so the catalog check happens where the catalog is allowed to be.

/** Generous but finite: the write path decides which of these names actually exist. */
const MAX_REQUESTED_SCOPES = 32;

export const createAdminApiKeySchema = z.object({
  name: trimmedString({
    min: 1,
    max: API_KEY_NAME_MAX_LENGTH,
    minMessage: validationKey("apiKeyNameRequired"),
    maxMessage: encodeValidationMessage("apiKeyNameMaxLength", { max: API_KEY_NAME_MAX_LENGTH }),
  }),
  scopes: z.array(trimmedString({
        min: 1,
        max: API_SCOPE_NAME_MAX_LENGTH,
        minMessage: validationKey("apiKeyScopesRequired"),
        maxMessage: encodeValidationMessage("maxLength", { max: API_SCOPE_NAME_MAX_LENGTH }),
      })).min(1, validationKey("apiKeyScopesRequired")).max(MAX_REQUESTED_SCOPES),
  expiresInDays: (z.number(validationKey("invalidNumber")).int(validationKey("apiKeyInvalidExpiry")).min(1, validationKey("apiKeyInvalidExpiry")).max(API_KEY_MAX_EXPIRY_DAYS, encodeValidationMessage("apiKeyExpiryMaxDays", { max: API_KEY_MAX_EXPIRY_DAYS }))).optional(),
});

export type CreateAdminApiKeySchema = z.output<typeof createAdminApiKeySchema>;

export const revokeAdminApiKeySchema = z.object({
  keyId: apiKeyIdField(),
});
