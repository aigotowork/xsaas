/** @aiPurpose Keep key capacity and audit changes inside their original D1 atomic boundaries. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { MAX_API_KEYS_PER_TEAM, MAX_API_KEYS_PER_USER } from "@xsaas/app/config/constants.ts";
import { didInsert, toUnixSeconds } from "@xsaas/saas-cloudflare/database/d1-write.ts";
import { LIVE_API_KEY_SQL, isLiveApiKey } from "./liveness";
import { apiKeyEventStatement } from "./audit";
import type { ApiKeyRepo } from "./contracts";
const SUMMARY_COLUMNS = {
  id: true,
  name: true,
  keyPrefix: true,
  last4: true,
  scopes: true,
  teamId: true,
  createdAt: true,
  lastUsedAt: true,
  expiresAt: true,
  revokedAt: true,
} as const;

function buildCapacityGuard({
  userId,
  teamId,
  nowSec,
}: {
  userId: string;
  teamId: string | null;
  nowSec: number;
}): { predicate: string; binds: (string | number)[] } {
  if (teamId) {
    return {
      predicate: `(SELECT COUNT(*) FROM api_key WHERE "teamId" = ? AND ${LIVE_API_KEY_SQL}) < ?`,
      binds: [teamId, nowSec, MAX_API_KEYS_PER_TEAM],
    };
  }

  return {
    predicate: `(SELECT COUNT(*) FROM api_key WHERE "userId" = ? AND "teamId" IS NULL AND ${LIVE_API_KEY_SQL}) < ?`,
    binds: [userId, nowSec, MAX_API_KEYS_PER_USER],
  };
}

/** @aiPurpose Bind key persistence to a borrowed request session. @aiUsage Never retain the database globally. */
export function createApiKeyRepo({ db }: { db: ReturnType<typeof getDB> }): ApiKeyRepo {
  return {
    findLiveParent({ keyId, userId, now }) {
      return db.query.apiKeyTable.findFirst({ where: { id: keyId, userId, RAW: (table) => isLiveApiKey({ now, table }) }, columns: { expiresAt: true } });
    },
    async insertWithAudit({ id, userId, teamId, name, generated, scopes, expiresAt, now, auditAt, actor }) {
      const d1 = db.$client;
      const nowSec = toUnixSeconds(now);
      const guard = buildCapacityGuard({ userId, teamId, nowSec });
      const insert = d1
        .prepare(
          `INSERT INTO api_key
             ("id", "createdAt", "updatedAt", "updateCounter", "userId", "teamId", "name", "keyHash",
              "keyPrefix", "last4", "scopes", "expiresAt", "revokedAt", "lastUsedAt")
           SELECT ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL
           WHERE ${guard.predicate}`,
        )
        .bind(
          id,
          nowSec,
          nowSec,
          userId,
          teamId,
          name,
          generated.hash,
          generated.prefix,
          generated.last4,
          JSON.stringify(scopes),
          expiresAt ? toUnixSeconds(expiresAt) : null,
          ...guard.binds,
        );

      const [result] = await d1.batch([
        insert,
        apiKeyEventStatement({ d1, actor, event: "created",
          afterScopes: scopes, predicate: "id = ? AND changes() = 1", binds: [id], occurredAt: auditAt }),
      ]);

      return didInsert(result) ? { createdAt: new Date(nowSec * 1000) } : null;
    },
    listPersonal({ userId, now }) {
      return db.query.apiKeyTable.findMany({ where: { userId, teamId: { isNull: true }, RAW: (table) => isLiveApiKey({ now, table }) }, columns: SUMMARY_COLUMNS, orderBy: { createdAt: "desc" } });
    },
    listTeam({ teamId, now }) {
      return db.query.apiKeyTable.findMany({ where: { teamId, RAW: (table) => isLiveApiKey({ now, table }) }, columns: SUMMARY_COLUMNS, orderBy: { createdAt: "desc" } });
    },
    findManaged({ keyId }) {
      return db.query.apiKeyTable.findFirst({ where: { id: keyId }, columns: { ...SUMMARY_COLUMNS, userId: true, keyHash: true } });
    },
    findOwner({ keyId }) {
      return db.query.apiKeyTable.findFirst({ where: { id: keyId }, columns: { id: true, userId: true, teamId: true } });
    },
    async replaceScopesWithAudit({ keyId, scopes, actor, now }) {
      const d1 = db.$client;
      const nowSec = toUnixSeconds(now);
      const [event] = await d1.batch([
        apiKeyEventStatement({ d1, actor, event: "scopes-updated", afterScopes: scopes,
          predicate: `id = ? AND ${LIVE_API_KEY_SQL}`, binds: [keyId, nowSec], occurredAt: now }),
        d1.prepare(`UPDATE api_key SET scopes = ?, updatedAt = ?, updateCounter = updateCounter + 1
          WHERE id = ? AND changes() = 1`).bind(JSON.stringify(scopes), nowSec, keyId),
      ]);
      return event.meta.changes === 1;
    },
  };
}
