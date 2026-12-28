import "server-only";
import { eq } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable } from "@xsaas/app/db/schema.ts";
import type { ApiKeyAuthorityRepo } from "./contracts";

export function createApiKeyAuthorityRepo({ db }: { db: ReturnType<typeof getDB> }): ApiKeyAuthorityRepo {
  return {
    findCurrent: (where) => db.query.apiKeyTable.findFirst({ where, columns: {
      id: true, userId: true, teamId: true, scopes: true, expiresAt: true, revokedAt: true, lastUsedAt: true,
    } }),
    async touch({ keyId, now }) {
      await db.update(apiKeyTable).set({ lastUsedAt: now }).where(eq(apiKeyTable.id, keyId));
    },
    listUserHashes: ({ userId }) => db.select({ keyHash: apiKeyTable.keyHash }).from(apiKeyTable).where(eq(apiKeyTable.userId, userId)),
  };
}
