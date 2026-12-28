/** @aiPurpose Append immutable key audit snapshots inside the guarded mutation batch. */
import "server-only";

import { API_KEY_AUDIT_ID_MAX_LENGTH, API_KEY_AUDIT_REASON_MAX_LENGTH, type ApiKeyAuditActor, type ApiKeyAuditEventInput } from "@xsaas/saas-server/modules/api-keys/audit-contracts.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

/** Build only inside the mutation's batch; SELECT reads the actual scope delta under isolation. */
export function apiKeyEventStatement({ d1, actor, event, afterScopes, predicate, binds, occurredAt }: {
  d1: D1DatabaseSession;
  occurredAt: Date;
  actor: ApiKeyAuditActor;
  event: ApiKeyAuditEventInput["event"];
  afterScopes: string[] | null;
  predicate: string;
  binds: (string | number | null)[];
}): D1PreparedStatement {
  if ((actor.actorId !== null && (!actor.actorId.trim() || actor.actorId.length > API_KEY_AUDIT_ID_MAX_LENGTH))
    || (actor.reason !== null && actor.reason.length > API_KEY_AUDIT_REASON_MAX_LENGTH)) {
    throw new Error("Invalid API key audit actor or reason");
  }
  return d1.prepare(`INSERT INTO api_key_event
    (id, occurredAt, keyId, userId, teamId, keyName, keyPrefix, last4, keyCreatedAt, keyExpiresAt,
      actorKind, actorId, event, beforeScopes, afterScopes, reason)
    SELECT ? || lower(hex(randomblob(16))), ?, id, userId, teamId, name, keyPrefix, last4,
      strftime('%Y-%m-%dT%H:%M:%fZ', createdAt, 'unixepoch'),
      CASE WHEN expiresAt IS NULL THEN NULL ELSE strftime('%Y-%m-%dT%H:%M:%fZ', expiresAt, 'unixepoch') END,
      ?, ?, ?, ${event === "created" ? "NULL" : "scopes"}, ?, ?
    FROM api_key WHERE ${predicate}`)
    .bind(`ake_${createRandomId()}`, occurredAt.toISOString(), actor.actorKind, actor.actorId,
      event, afterScopes === null ? null : JSON.stringify(afterScopes), actor.reason, ...binds);
}
