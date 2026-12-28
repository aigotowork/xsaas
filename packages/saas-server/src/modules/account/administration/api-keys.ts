/** @aiPurpose Gate internal issuance and public-catalog customer recovery with explicit dependencies. */
import "server-only";
import { API_KEY_PREFIX_ADMIN } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { isAdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { apiKeyExpiryFromDays, type ApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { CreateAdminApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/admin-api-key.schema.ts";
import { adminCustomerApiKeyQuerySchema, revokeCustomerApiKeySchema, type AdminCustomerApiKeyQuery, type RevokeCustomerApiKeyInput } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import type { AdminApiKeyAdministration, AdminCustomerApiKeyWorkspace } from "./contracts";
import type { AdminApiKeyDependencies } from "./ports";
/** @aiPurpose Bind browser-only key administration and trusted demotion cleanup. @aiUsage Current live browser authority is checked at each public browser operation. */
export function createAdminApiKeyAdministration({ repo, access, keys, maintenance, readFeature, now }: AdminApiKeyDependencies): AdminApiKeyAdministration {
  return { createAdminApiKey, listAdminApiKeys, revokeAdminApiKey, revokeInternalApiKeysForUser,
    getAdminCustomerApiKeys, revokeCustomerApiKey, getAdminApiKeyFeatureState };
  async function getAdminApiKeyFeatureState(): Promise<AdminCustomerApiKeyWorkspace["featureState"]> {
    return readFeature().then((enabled) => enabled ? "enabled" as const : "disabled" as const).catch(() => "unavailable" as const);
  }
  async function createAdminApiKey(input: CreateAdminApiKeySchema) {
    await access.requireLiveBrowserAdmin();

    // The catalog check lives here, not in the schema: the schema is shared with a client form, and
    // the internal catalog is `server-only`. A public scope is refused too — this door mints internal
    // credentials, and account settings is where a normal key is created.
    const unknown = input.scopes.filter((scope) => !isAdminScope(scope));

    if (unknown.length > 0) {
      throw new ActionError("INPUT_PARSE_ERROR", `Not an internal scope: ${unknown.join(", ")}`);
    }

    return keys.issueApiKey({
      teamId: null,
      name: input.name,
      scopes: input.scopes,
      expiresAt: apiKeyExpiryFromDays({ days: input.expiresInDays, now: now() }),
      isAllowedScope: isAdminScope,
      keyPrefix: API_KEY_PREFIX_ADMIN,
    });
  }

  /**
   * The caller's own internal keys. These are deliberately absent from account settings and from
   * `GET /api/v1/api-keys`, so this page is where their owner sees and revokes them.
   */
  async function listAdminApiKeys(): Promise<ApiKeySummary[]> {
    await access.requireLiveBrowserAdmin();

    return keys.listOwnInternalApiKeys();
  }

  async function revokeAdminApiKey({ keyId }: { keyId: string }): Promise<void> {
    await access.requireLiveBrowserAdmin();

    await keys.revokeApiKey({ keyId });
  }

  /**
   * Revoke every internal key belonging to a user, for the demotion path in `setUserRole`.
   *
   * Deleted, not stamped: no surface has ever shown a revoked row, so a tombstone would only delay
   * this. `deleteApiKeysByIds` stamps each chunk revoked before it deletes it, so a chunk D1 refuses
   * is left dead rather than live, and the retention sweep collects it.
   *
   * Deliberately not built on `revokeApiKey`: that one is owner-authenticated and would refuse keys
   * belonging to the user being demoted, who is not the admin making the call. It also has no
   * caller-facing guard of its own — `setUserRole` is the only entry, and it proves admin first.
   * `setUserRole` still calls `updateAllSessionsOfUser` right after for the session side.
   */
  async function revokeInternalApiKeysForUser({ userId }: { userId: string }): Promise<number> {
    const selectedKeys = await repo.listUserScopes({ userId });

    const internalKeyIds = selectedKeys
      .filter((key) => key.scopes.some(isAdminScope))
      .map((key) => key.id);

    return maintenance.deleteApiKeysByIds({ ids: internalKeyIds });
  }

  /** Browser recovery is independent of feature admission; failed feature reads remain visible. */
  async function getAdminCustomerApiKeys(input: AdminCustomerApiKeyQuery): Promise<AdminCustomerApiKeyWorkspace> {
    await access.requireLiveBrowserAdmin();
    const query = adminCustomerApiKeyQuerySchema.parse(input);
    const [page, audit, featureState] = await Promise.all([
      query.view === "history" ? repo.listCustomerKeyHistory(query) : repo.listCustomerKeys(query),
      query.keyId ? repo.readCustomerKeyAudit({ keyId: query.keyId, page: query.auditPage }) : null,
      getAdminApiKeyFeatureState(),
    ]);
    return { ...page, featureState, audit };
  }

  async function revokeCustomerApiKey(input: RevokeCustomerApiKeyInput): Promise<{ success: true; userId: string; teamId: string | null }> {
    const actorId = await access.requireLiveBrowserAdmin();
    const { keyId, userId, reason } = revokeCustomerApiKeySchema.parse(input);
    const key = await repo.findCustomerKey({ keyId, userId });
    if (!key) {
      throw new ActionError("NOT_FOUND", { key: "Client.Admin.CustomerApiKeys.notFound" });
    }
    await maintenance.deleteApiKeysByIds({ ids: [key.id], actor: { actorKind: "admin", actorId, reason } });
    return { success: true, userId, teamId: key.teamId };
  }

}
