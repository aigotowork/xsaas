/** @aiPurpose Persist credential mutations and their immutable audit together. */
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import type { ApiKeyAuditActor } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import type { GeneratedApiKey, StoredApiKey, ManagedApiKey } from "@xsaas/saas-server/modules/api-keys/model.ts";

export interface ApiKeyRepo {
  findLiveParent(input: { keyId: string; userId: string; now: Date }): Promise<{ expiresAt: Date | null } | undefined>;
  insertWithAudit(input: { id: string; userId: string; teamId: string | null; name: string;
    generated: GeneratedApiKey; scopes: GrantedScope[]; expiresAt: Date | null; now: Date; auditAt: Date; actor: ApiKeyAuditActor }): Promise<{ createdAt: Date } | null>;
  listPersonal(input: { userId: string; now: Date }): Promise<StoredApiKey[]>;
  listTeam(input: { teamId: string; now: Date }): Promise<StoredApiKey[]>;
  findManaged(input: { keyId: string }): Promise<ManagedApiKey | undefined>;
  findOwner(input: { keyId: string }): Promise<{ id: string; userId: string; teamId: string | null } | undefined>;
  replaceScopesWithAudit(input: { keyId: string; scopes: GrantedScope[]; actor: ApiKeyAuditActor; now: Date }): Promise<boolean>;
}

export interface ApiKeyDeletionRepo {
  revokeAndDeleteChunk(input: { ids: readonly string[]; onlyDeadAt?: Date | undefined; actor: ApiKeyAuditActor; now: Date }): Promise<{ keyHash: string }[]>;
}

export interface ApiKeyAuthority {
  id: string;
  userId: string;
  teamId: string | null;
  scopes: string[];
  expiresAt: Date | null;
  revokedAt: Date | null;
  lastUsedAt: Date | null;
}
export type ApiKeyAuthorityLookup = { keyHash: string } | { id: string; userId: string };

/** Primary-session credential facts; absent credentials return undefined, I/O errors propagate. */
export interface ApiKeyAuthorityRepo {
  findCurrent(input: ApiKeyAuthorityLookup): Promise<ApiKeyAuthority | undefined>;
  touch(input: { keyId: string; now: Date }): Promise<void>;
  listUserHashes(input: { userId: string }): Promise<{ keyHash: string }[]>;
}
