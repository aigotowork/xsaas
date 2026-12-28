import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";

export interface StoredApiKey extends Omit<ApiKeySummary, "scopes"> {
  scopes: string[];
  revokedAt: Date | null;
}

export interface ManagedApiKey extends StoredApiKey {
  userId: string;
  keyHash: string;
}

export interface GeneratedApiKey { secret: string; hash: string; prefix: string; last4: string }

export interface ApiKeySummary {
  id: string;
  name: string;
  keyPrefix: string;
  last4: string;
  /** Only the scopes the key can actually exercise; `toSummary` narrows the stored row. */
  scopes: GrantedScope[];
  teamId: string | null;
  createdAt: Date;
  lastUsedAt: Date | null;
  expiresAt: Date | null;
}

