export const API_KEY_AUDIT_ID_MAX_LENGTH = 255;
export const API_KEY_AUDIT_REASON_MAX_LENGTH = 1000;

export interface ApiKeyAuditActor {
  actorKind: "user" | "api-key" | "admin" | "system";
  actorId: string | null;
  reason: string | null;
}

export interface ApiKeyAuditEventInput extends ApiKeyAuditActor {
  keyId: string;
  userId: string;
  teamId: string | null;
  event: "created" | "scopes-updated" | "revoked" | "expired";
  beforeScopes: string[] | null;
  afterScopes: string[] | null;
  keyName: string;
  keyPrefix: string;
  last4: string;
  keyCreatedAt: string;
  keyExpiresAt: string | null;
}
