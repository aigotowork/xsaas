/** @aiPurpose Persist guarded Ledger commands and return pure optimistic snapshots. */
import "server-only";
import type { BillingDatabase } from "./database";
import type { billingBucketTable, billingGrantTable, billingOperationTable, billingEventTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingLedgerRepo } from "./contracts";
import type { BillingStatement as Statement } from "./statements";
import { compileLedgerIntent } from "./ledger-intents";
import { insert, isRetryableConflict } from "./ledger-statements";
import { sourceFundingFence } from "./source-funding";
import { promotionRecipientQuery } from "./eligibility";
import { grantSnapshot, bucketSnapshot, operationSnapshot, eventProjection } from "./ledger-mapping";
import { canonical, targetFields, targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { balanceKey } from "@xsaas/saas-server/modules/billing/ledger/allocation.ts";
import { PROMOTION_SOURCE_SCOPE_KEY } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { BillingCommand, LedgerResult, LedgerEntry } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import type { LedgerBalanceSnapshot, BillingHistoryItems } from "@xsaas/saas-server/modules/billing/model/index.ts";

type BucketRow = typeof billingBucketTable.$inferSelect;
type GrantRow = typeof billingGrantTable.$inferSelect;
type OperationRow = Omit<typeof billingOperationTable.$inferSelect, "charges" | "settledCharges"> & { charges: string; settledCharges: string };
type EventRow = Omit<typeof billingEventTable.$inferSelect, "change"> & { change: string };

export function createBillingLedgerRepo({ db }: { db: BillingDatabase }): BillingLedgerRepo {
  const session = db.$client;
  async function rows<T>({ query, values = [] }: Statement): Promise<T[]> {
    return (await session.prepare(query).bind(...values).all<T>()).results;
  }
  function one<T>({ query, values = [] }: Statement): Promise<T | null> {
    return session.prepare(query).bind(...values).first<T>();
  }
  return {
    async readCommand({ target, requestKey }) {
      const receipt = await one<{ command: string; result: string }>({ query: 'SELECT command, result FROM billing_receipt WHERE "scopeKey" = ? AND "requestKey" = ?', values: [targetKey(target), requestKey] });
      return receipt ? { ...JSON.parse(receipt.command) as { method: string; input: BillingCommand }, result: JSON.parse(receipt.result) as LedgerResult<unknown> } : null;
    },
    async commitCommand({ method, input, intents, result, now }) {
      const receiptId = crypto.randomUUID();
      const statements = [insert({ table: "billing_receipt", row: { receiptId, ...targetFields(input.target), requestKey: input.requestKey,
        command: canonical({ method, input }), result: canonical(result), guard: 1, createdAt: now } })];
      for (const intent of intents) {
        for (const write of compileLedgerIntent({ intent, db })) {
          statements.push(write, { query: 'UPDATE billing_receipt SET guard = CASE WHEN changes() = 1 THEN 1 ELSE NULL END WHERE "receiptId" = ?', values: [receiptId] });
        }
      }
      try {
        await session.batch(statements.map((statement) => session.prepare(statement.query).bind(...(statement.values ?? []))));
        return "committed";
      } catch (error) {
        if (isRetryableConflict(error)) {
          return "conflict";
        }
        throw error;
      }
    },
    async loadBalances({ target, charges, now, operationId, grantId, funding = false }): Promise<LedgerBalanceSnapshot> {
      const ids = [...new Set(charges.map((charge) => balanceKey({ target, charge })))];
      if (ids.length === 0) {
        return { balances: [], buckets: [], grants: [], allocations: [] };
      }
      const placeholders = ids.map(() => "?").join(",");
      const balances = await rows<{ balanceId: string; version: number }>({ query: 'SELECT "balanceId", version FROM billing_balance WHERE "balanceId" IN (' + placeholders + ')', values: ids });
      if (funding) {
        return { balances, buckets: [], grants: [], allocations: [] };
      }
      const bucketQuery: Statement = operationId ? {
        query: 'SELECT b.*, a.amount AS "allocationAmount" FROM billing_bucket b JOIN billing_allocation a ON a."bucketId" = b."bucketId" WHERE a."operationId" = ? AND b."scopeKey" = ?', values: [operationId, targetKey(target)],
      } : grantId ? { query: 'SELECT * FROM billing_bucket WHERE "grantId" = ? AND "scopeKey" = ?', values: [grantId, targetKey(target)] }
        : { query: `SELECT * FROM billing_bucket WHERE "balanceId" IN (${placeholders}) AND (
          (revoked = 0 AND "startsAt" <= ? AND ("expiresAt" IS NULL OR "expiresAt" > ?) AND available > 0)
          OR (kind = 'period_quota' AND (held > 0 OR consumed > 0)))`, values: [...ids, now, now] };
      const [buckets, grants] = await Promise.all([
        rows<BucketRow & { allocationAmount?: number }>(bucketQuery),
        operationId || grantId || !charges.some((charge) => charge.kind === "period_quota") ? Promise.resolve([]) : rows<GrantRow>({
          query: `SELECT g.* FROM billing_balance b JOIN billing_grant g ON b."scopeKey" = g."scopeKey"
            AND b.kind = g.kind AND b."definitionId" = g."definitionId" AND b.unit = g.unit
            AND b."periodStart" = g."periodStart" AND b."periodEnd" = g."periodEnd"
            WHERE g."scopeKey" = ? AND g.kind = 'period_quota'
            AND g."revokedAt" IS NULL AND g."startsAt" <= ? AND (g."expiresAt" IS NULL OR g."expiresAt" > ?)
            AND b."balanceId" IN (${placeholders})`, values: [targetKey(target), now, now, ...ids] }),
      ]);
      return { balances, buckets: buckets.map(bucketSnapshot), grants: grants.map(grantSnapshot), allocations: operationId ? buckets.map((bucket) => ({ bucketId: bucket.bucketId, amount: bucket.allocationAmount ?? 0 })) : [] };
    },
    async readGrant({ target, grantId }) {
      const row = await one<GrantRow>({ query: 'SELECT * FROM billing_grant WHERE "grantId" = ? AND "scopeKey" = ?', values: [grantId, targetKey(target)] });
      return row ? grantSnapshot(row) : null;
    },
    async readOperation({ target, operationId, requestKey }) {
      const row = await one<OperationRow>({ query: 'SELECT * FROM billing_operation WHERE "scopeKey" = ? AND "' + (operationId ? "operationId" : "requestKey") + '" = ?', values: [targetKey(target), operationId ?? requestKey ?? ""] });
      return row ? operationSnapshot(row) : null;
    },
    async readSource({ target, sourceKey }) {
      const source = await one<{ sourceRecordId: string; parameters: string }>({ query: 'SELECT "sourceRecordId", parameters FROM billing_source WHERE "scopeKey" = ? AND "sourceKey" = ?', values: [targetKey(target), sourceKey] });
      if (!source) {
        return null;
      }
      return { parameters: source.parameters, grants: (await rows<GrantRow>({ query: 'SELECT * FROM billing_grant WHERE "sourceRecordId" = ?', values: [source.sourceRecordId] })).map(grantSnapshot) };
    },
    async isSourceFundingOpen({ command }) {
      const fence = sourceFundingFence(command);
      return !fence || (await one(fence.read)) !== null;
    },
    readPromotionRecipient: (input) => one(promotionRecipientQuery(input)),
    readSourceState: ({ requestKey }) => one({ query: 'SELECT parameters FROM billing_commerce_request WHERE "scopeKey" = ? AND "requestKey" = ?', values: [PROMOTION_SOURCE_SCOPE_KEY, requestKey] }),
    async listSourceGrants({ target, sourceId }) {
      return (await rows<GrantRow>({ query: 'SELECT * FROM billing_grant WHERE "sourceKind" = ? AND "sourceId" = ? AND "scopeKey" = ? ORDER BY "grantId"', values: ["promotion", sourceId, targetKey(target)] })).map(grantSnapshot);
    },
    async listSourceBuckets({ target, sourceId }) {
      return (await rows<BucketRow>({ query: 'SELECT b.* FROM billing_bucket b JOIN billing_grant g ON g."grantId" = b."grantId" WHERE g."sourceKind" = ? AND g."sourceId" = ? AND b."scopeKey" = ?', values: ["promotion", sourceId, targetKey(target)] })).map(bucketSnapshot);
    },
    async readBalanceFacts({ target }) {
      const [buckets, grants] = await Promise.all([
        rows<BucketRow>({ query: 'SELECT * FROM billing_bucket WHERE "scopeKey" = ?', values: [targetKey(target)] }),
        rows<GrantRow>({ query: `SELECT * FROM billing_grant WHERE "scopeKey" = ? AND kind = 'period_quota'`, values: [targetKey(target)] }),
      ]);
      return { buckets: buckets.map(bucketSnapshot), grants: grants.map(grantSnapshot) };
    },
    async readHistory<K extends keyof BillingHistoryItems>({ kind, filter, after, limit }: { kind: K; filter: import("@xsaas/saas-server/modules/billing/ledger/contracts.ts").PageInput; after: { position: number; id: string } | null; limit: number }) {
      const { table, id, order } = HISTORY[kind];
      const values: (string | number | null)[] = [targetKey(filter.target)];
      let query = 'SELECT * FROM ' + table + ' WHERE "scopeKey" = ?';
      if (after) {
        query += ` AND ("${order}" < ? OR ("${order}" = ? AND "${id}" < ?))`;
        values.push(after.position, after.position, after.id);
      }
      if (filter.state && kind === "operations") {
        query += " AND state = ?"; values.push(filter.state);
      }
      if (filter.type && kind === "events") {
        query += " AND type = ?"; values.push(filter.type);
      }
      if (filter.operationId && ["operations", "events", "ledger"].includes(kind)) {
        query += ' AND "operationId" = ?'; values.push(filter.operationId);
      }
      if (filter.from !== undefined) {
        query += ' AND "createdAt" >= ?'; values.push(filter.from);
      }
      if (filter.until !== undefined) {
        query += ' AND "createdAt" < ?'; values.push(filter.until);
      }
      query += ` ORDER BY "${order}" DESC, "${id}" DESC LIMIT ?`; values.push(limit);
      const found = await rows<Record<string, unknown>>({ query, values });
      return found.map((row) => ({ item: historyProjection({ kind, row }) as BillingHistoryItems[K], position: row[order] as number, id: row[id] as string }));
    },
    getBookmark: () => session.getBookmark(),
  };
}
const HISTORY = {
  operations: { table: "billing_operation", id: "operationId", order: "createdAt" },
  grants: { table: "billing_grant", id: "grantId", order: "createdAt" },
  buckets: { table: "billing_bucket", id: "bucketId", order: "createdAt" },
  events: { table: "billing_event", id: "eventId", order: "sequence" },
  ledger: { table: "billing_ledger", id: "entryId", order: "createdAt" },
} as const;
function historyProjection({ kind, row }: { kind: keyof BillingHistoryItems; row: Record<string, unknown> }): BillingHistoryItems[keyof BillingHistoryItems] {
  switch (kind) {
    case "operations": { const { version: __version, ...value } = operationSnapshot(row as OperationRow); return value; }
    case "grants": { const { sourceRecordId: __source, version: __version, createdAt: __created, ...value } = grantSnapshot(row as GrantRow); return value; }
    case "buckets": { const { target: __target, balanceId: __balance, version: __version, createdAt: __created, ...value } = bucketSnapshot(row as BucketRow); return value; }
    case "events": return eventProjection(row as EventRow);
    case "ledger": return { entryId: row.entryId, eventId: row.eventId, bucketId: row.bucketId, operationId: row.operationId,
      availableDelta: row.availableDelta, heldDelta: row.heldDelta, consumedDelta: row.consumedDelta, expiredDelta: row.expiredDelta,
      reversedDelta: row.reversedDelta, createdAt: row.createdAt } as LedgerEntry;
  }
}
