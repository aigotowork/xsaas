import { API_KEY_MAX_EXPIRY_DAYS, API_KEY_NAME_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { API_SCOPE_NAMES } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { teamIdField, idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { encodeValidationMessage, trimmedString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";


const API_KEY_NAME_REQUIRED_MESSAGE = validationKey("apiKeyNameRequired");
const API_KEY_SCOPES_REQUIRED_MESSAGE = validationKey("apiKeyScopesRequired");

const apiKeyNameField = trimmedString({
  min: 1,
  max: API_KEY_NAME_MAX_LENGTH,
  minMessage: API_KEY_NAME_REQUIRED_MESSAGE,
  maxMessage: encodeValidationMessage("apiKeyNameMaxLength", { max: API_KEY_NAME_MAX_LENGTH }),
});

/** The key id, wherever it arrives: a form body, an action input, or a REST path parameter. */
export function apiKeyIdField() {
  return idField(validationKey("apiKeyIdRequired"));
}

// Capped at the catalog size: every scope at once is the most a key can ever legitimately hold,
// and duplicates buy a caller nothing but work for us.
export const apiKeyScopesField = z.array(z.enum(API_SCOPE_NAMES, validationKey("apiKeyInvalidScope"))).min(1, API_KEY_SCOPES_REQUIRED_MESSAGE).max(API_SCOPE_NAMES.length);

// Omitted = never expires. Days rather than a date so the client never has to agree with the
// server about time zones.
const apiKeyExpiryField = z.number(validationKey("apiKeyInvalidExpiry")).int(validationKey("apiKeyInvalidExpiry")).min(1, validationKey("apiKeyInvalidExpiry")).max(API_KEY_MAX_EXPIRY_DAYS, encodeValidationMessage("apiKeyExpiryMaxDays", { max: API_KEY_MAX_EXPIRY_DAYS }));

// An account-only scope alongside a `teamId` is expressible here but deliberately not refused
// here: a custom `check` reaches a machine caller as a bare `invalid_value` on `/scopes`, while
// `createApiKey` names the offending scopes and the way out. The picker never offers them, so the
// combination only ever arrives from a hand-built request — the caller that needs the better error.
export const createApiKeySchema = z.object({
  name: apiKeyNameField,
  scopes: apiKeyScopesField,
  teamId: teamIdField().optional(),
  expiresInDays: apiKeyExpiryField.optional(),
});

export type CreateApiKeySchema = z.output<typeof createApiKeySchema>;

// Scopes only: renaming a key is cosmetic, while extending its life without re-issuing the secret
// is a different risk posture, so neither is editable here.
export const updateApiKeyScopesSchema = z.object({
  keyId: apiKeyIdField(),
  scopes: apiKeyScopesField,
});

export type UpdateApiKeyScopesSchema = z.output<typeof updateApiKeyScopesSchema>;
