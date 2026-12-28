/** @aiPurpose Define API Key issuance, owner management and trusted cleanup capabilities. */
import type { ApiKeyAuditActor } from "./audit-contracts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { ApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import type { CreateApiKeySchema } from "@xsaas/saas-server/modules/identity/schemas/api-key.schema.ts";
export interface CreatedApiKey {
  key: ApiKeySummary;
  /** Returned exactly once, at creation; it is never recoverable afterwards. */
  secret: string;
}

export interface CreateApiKeyParams {
  teamId?: string | null;
  name: string;
  scopes: string[];
  expiresAt?: Date | null;
}

export interface IssueApiKeyParams extends CreateApiKeyParams {
  /**
   * The catalog this door mints from. `issueApiKey` never names a catalog itself, so the public
   * door and the internal one share one creation policy and disagree on nothing but this predicate
   * and the prefix beside it.
   */
  isAllowedScope: (scope: string) => scope is GrantedScope;
  keyPrefix: string;
}

export interface PublicApiKeySummary extends Omit<ApiKeySummary, "scopes"> {
  scopes: ApiScope[];
}

export interface ApiKeyService {
  createApiKeyFromInput(input: CreateApiKeySchema): Promise<CreatedApiKey>;
  createApiKey(input: CreateApiKeyParams): Promise<CreatedApiKey>;
  issueApiKey(input: IssueApiKeyParams): Promise<CreatedApiKey>;
  listUserApiKeys(): Promise<PublicApiKeySummary[]>;
  listOwnInternalApiKeys(): Promise<ApiKeySummary[]>;
  listTeamApiKeys(input: { teamId: string }): Promise<PublicApiKeySummary[]>;
  updateApiKeyScopes(input: { keyId: string; scopes: string[] }): Promise<ApiKeySummary>;
  revokeApiKey(input: { keyId: string }): Promise<{ success: true }>;
}
/** Trusted cleanup: user/admin callers supply their actor; unattended maintenance uses system. */
export interface ApiKeyMaintenance {
  deleteApiKeysByIds(input: DeleteApiKeysInput): Promise<number>;
}
export interface DeleteApiKeysInput {
  ids: readonly string[];
  onlyDeadAt?: Date | undefined;
  actor?: ApiKeyAuditActor;
}
export interface ApiKeyFeaturePolicy {
  areApiKeysEnabled(): Promise<boolean>;
  requireApiKeysEnabled(): Promise<void>;
}

export type ApiKeyFeatureAvailability = "enabled" | "disabled" | "unavailable";

import type { ApiKeySummary } from "./model";
export type { ApiKeySummary } from "./model";
