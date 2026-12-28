/** @aiPurpose Read bounded customer key metadata and immutable audit history in D1. */
import "server-only";
import { and, desc, eq, isNotNull, isNull, not, or, sql, type SQL, type AnyColumn } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyEventTable, apiKeyTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { isLiveApiKey, customerApiKeyScopes } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import type { AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import type { AdminCustomerApiKey, CustomerKeyPage, CustomerKeyAuditPage, CustomerKeyStatus } from "@xsaas/saas-server/modules/account/administration/model.ts";
import type { AdminApiKeyRepo } from "./contracts";
const CUSTOMER_KEY_AUDIT_PAGE_SIZE = 20;
/** @aiPurpose Bind staff key metadata persistence. @aiUsage Inject request storage and trusted clock; secret/hash never enter the result. */
export function createAdminApiKeyRepo({ db, now }: { db: ReturnType<typeof getDB>; now: () => Date }): AdminApiKeyRepo {
  return {
    listCustomerKeys, listCustomerKeyHistory, readCustomerKeyAudit,
    listUserScopes: ({ userId }) => db.query.apiKeyTable.findMany({ where: { userId }, columns: { id: true, scopes: true } }),
    async findCustomerKey({ keyId, userId }) {
      const [key] = await db.select({ id: apiKeyTable.id, teamId: apiKeyTable.teamId }).from(apiKeyTable)
        .where(and(eq(apiKeyTable.id, keyId), eq(apiKeyTable.userId, userId), customerApiKeyScopes(apiKeyTable.scopes))).limit(1);
      return key;
    },
  };
  function textMatch({ columns, query }: { columns: AnyColumn[]; query: string }): SQL | undefined {
    if (!query) {
      return undefined;
    }
    return or(...columns.map((column) => sql`instr(lower(coalesce(${column}, '')), lower(${query})) > 0`));
  }

  async function listCustomerKeys(query: AdminCustomerApiKeyQuery): Promise<CustomerKeyPage> {
    const live = isLiveApiKey({ now: now() });
    const where = and(
      customerApiKeyScopes(apiKeyTable.scopes),
      query.userId ? eq(apiKeyTable.userId, query.userId) : undefined,
      query.teamId ? eq(apiKeyTable.teamId, query.teamId) : undefined,
      query.status === "active" ? live : query.status === "expired" ? and(not(live), isNull(apiKeyTable.revokedAt)) : undefined,
      textMatch({ columns: [apiKeyTable.id, apiKeyTable.name, apiKeyTable.keyPrefix, apiKeyTable.last4, userTable.email, teamTable.name], query: query.query }),
    );
    const projection = {
      rowId: apiKeyTable.id, id: apiKeyTable.id, name: apiKeyTable.name, keyPrefix: apiKeyTable.keyPrefix,
      last4: apiKeyTable.last4, userId: apiKeyTable.userId, ownerLabel: userTable.email,
      teamId: apiKeyTable.teamId, teamLabel: teamTable.name, scopes: apiKeyTable.scopes,
      createdAt: apiKeyTable.createdAt, lastUsedAt: apiKeyTable.lastUsedAt,
      expiresAt: apiKeyTable.expiresAt, revokedAt: apiKeyTable.revokedAt,
      status: sql<CustomerKeyStatus>`case when ${isNotNull(apiKeyTable.revokedAt)} then 'revoked' when ${live} then 'active' else 'expired' end`,
    };
    const [items, [count]] = await Promise.all([
      db.select(projection).from(apiKeyTable).leftJoin(userTable, eq(apiKeyTable.userId, userTable.id))
        .leftJoin(teamTable, eq(apiKeyTable.teamId, teamTable.id)).where(where)
        .orderBy(desc(apiKeyTable.createdAt), desc(apiKeyTable.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize),
      db.select({ total: sql<number>`count(*)` }).from(apiKeyTable).leftJoin(userTable, eq(apiKeyTable.userId, userTable.id))
        .leftJoin(teamTable, eq(apiKeyTable.teamId, teamTable.id)).where(where),
    ]);
    return { items, totalCount: count.total, page: query.page, pageSize: query.pageSize };
  }

  async function listCustomerKeyHistory(query: AdminCustomerApiKeyQuery): Promise<CustomerKeyPage> {
    const event = apiKeyEventTable;
    const where = and(
      customerApiKeyScopes(event.beforeScopes),
      or(eq(event.event, "revoked"), eq(event.event, "expired")),
      query.status === "all" ? undefined : eq(event.event, query.status === "revoked" ? "revoked" : "expired"),
      query.userId ? eq(event.userId, query.userId) : undefined,
      query.teamId ? eq(event.teamId, query.teamId) : undefined,
      textMatch({ columns: [event.keyId, event.keyName, event.keyPrefix, event.last4, userTable.email, teamTable.name], query: query.query }),
    );
    const [rows, [count]] = await Promise.all([
      db.select({ rowId: event.id, id: event.keyId, name: event.keyName, keyPrefix: event.keyPrefix, last4: event.last4,
        userId: event.userId, ownerLabel: userTable.email, teamId: event.teamId, teamLabel: teamTable.name,
        scopes: event.beforeScopes, createdAt: event.keyCreatedAt, expiresAt: event.keyExpiresAt, occurredAt: event.occurredAt, event: event.event,
      }).from(event).leftJoin(userTable, eq(event.userId, userTable.id)).leftJoin(teamTable, eq(event.teamId, teamTable.id))
        .where(where).orderBy(desc(event.occurredAt), desc(event.id)).limit(query.pageSize).offset((query.page - 1) * query.pageSize),
      db.select({ total: sql<number>`count(*)` }).from(event).leftJoin(userTable, eq(event.userId, userTable.id))
        .leftJoin(teamTable, eq(event.teamId, teamTable.id)).where(where),
    ]);
    const items = rows.map((row): AdminCustomerApiKey => ({
      rowId: row.rowId, id: row.id ?? row.rowId, name: row.name, keyPrefix: row.keyPrefix, last4: row.last4,
      userId: row.userId, ownerLabel: row.ownerLabel, teamId: row.teamId, teamLabel: row.teamLabel,
      scopes: row.scopes ?? [], createdAt: row.createdAt ? new Date(row.createdAt) : null,
      expiresAt: row.expiresAt ? new Date(row.expiresAt) : null, lastUsedAt: null,
      revokedAt: row.event === "revoked" ? new Date(row.occurredAt) : null,
      status: row.event === "revoked" ? "revoked" : "expired",
    }));
    return { items, totalCount: count.total, page: query.page, pageSize: query.pageSize };
  }

  async function readCustomerKeyAudit({ keyId, page }: { keyId: string; page: number }): Promise<CustomerKeyAuditPage> {
    const event = apiKeyEventTable;
    const where = and(eq(event.keyId, keyId), customerApiKeyScopes(event.beforeScopes), customerApiKeyScopes(event.afterScopes));
    const [events, [count]] = await Promise.all([
      db.select({ id: event.id, keyId: event.keyId, userId: event.userId, teamId: event.teamId,
        keyName: event.keyName, keyPrefix: event.keyPrefix, last4: event.last4,
        keyCreatedAt: event.keyCreatedAt, keyExpiresAt: event.keyExpiresAt,
        occurredAt: event.occurredAt, event: event.event, actorKind: event.actorKind, actorId: event.actorId,
        beforeScopes: event.beforeScopes, afterScopes: event.afterScopes, reason: event.reason,
      }).from(event).where(where).orderBy(desc(event.occurredAt), desc(event.id))
        .limit(CUSTOMER_KEY_AUDIT_PAGE_SIZE).offset((page - 1) * CUSTOMER_KEY_AUDIT_PAGE_SIZE),
      db.select({ total: sql<number>`count(*)` }).from(event).where(where),
    ]);
    return { keyId, events, totalCount: count.total, page, pageSize: CUSTOMER_KEY_AUDIT_PAGE_SIZE };
  }

}
