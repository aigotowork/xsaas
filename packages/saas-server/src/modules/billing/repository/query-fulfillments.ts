/** @aiPurpose Read logical fulfillment effects and independently paged execution attempts. */
import "server-only";
import { and, count, desc, eq, getTableColumns, inArray, sql } from "drizzle-orm";
import { billingFulfillmentTable as fulfillments, billingFulfillmentAttemptTable as attempts, billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";

import type { BillingReadContext } from "./read-context";
import { toBillingPurchase as toPurchase } from "./purchase";
import type { Fulfillment } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { FulfillmentAttemptQueryInput, FulfillmentQueryInput, FulfillmentQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";

const ROOT_BATCH_SIZE = 40;

/** @aiPurpose Observe logical effects and bounded attempt summaries without recovery. @aiUsage Pass a staff scope or an exact purchase/payment relationship. */
export async function listAdminFulfillments({ input, context, relation }: { input: FulfillmentQueryInput; context: BillingReadContext; relation: { keys: string[]; limitations: string[] } | null }) {
  const timeField = input.timeField ?? "createdAt";

  const rows = relation?.limitations.length ? [] : await context.db.select().from(fulfillments).where(and(
    queryScopeCondition({ scope: input.scope, columns: fulfillments }),
    ...fulfillmentFilters(input),
    relation ? inArray(fulfillments.effectKey, sql`(select value from json_each(${JSON.stringify(relation.keys)}))`) : undefined,
    input.fulfillmentId || input.sourceId || input.paymentFactId ? (input.time ? queryTimeCondition({ column: fulfillments[timeField], time: input.time }) : undefined)
      : queryTimeCondition({ column: fulfillments[timeField], time: queryWindow({ input, now: context.now }) }),
    queryCursorCondition({ input, collection: "fulfillments", order: fulfillments[timeField], id: fulfillments.id }),
  )).orderBy(desc(fulfillments[timeField]), desc(fulfillments.id)).limit(queryLimit(input) + 1);
  const page = queryPage({ rows, input, collection: "fulfillments", now: context.now,
    position: (row) => ({ time: row[timeField], id: row.id }), limitations: relation?.limitations });
  const history = await fulfillmentAttemptHistory({ fulfillmentIds: page.items.map((item) => item.id), context });
  return { ...page, items: page.items.map((row): Omit<FulfillmentQueryRecord, "phase"> => ({
    id: row.id, workspaceId: row.workspaceId, sourceId: row.sourceId, status: row.status as Fulfillment["status"], code: row.code,
    effect: row.effectSnapshot, target: row.effectSnapshot.target, grantId: row.grantId, attempts: [],
    dueAt: row.dueAt, nextAttemptAt: row.nextAttemptAt, createdAt: row.createdAt, updatedAt: row.updatedAt,
    attemptCount: history.get(row.id)?.count ?? 0, lastAttempt: history.get(row.id)?.last ?? null,
  })) };
}

/** @aiPurpose Page original execution attempts independently from logical effects. @aiUsage Use the selected fulfillment ID and staff scope. */
export async function listAdminFulfillmentAttempts({ input, context }: { input: FulfillmentAttemptQueryInput; context: BillingReadContext }) {
  const rows = await context.db.select({ attempt: attempts }).from(attempts).innerJoin(fulfillments, eq(fulfillments.id, attempts.fulfillmentId))
    .where(and(eq(attempts.fulfillmentId, input.fulfillmentId), queryScopeCondition({ scope: input.scope, columns: fulfillments }),
      input.time ? queryTimeCondition({ column: attempts.startedAt, time: input.time }) : undefined,
      queryCursorCondition({ input, collection: "fulfillment_attempts", order: attempts.startedAt, id: attempts.id })))
    .orderBy(desc(attempts.startedAt), desc(attempts.id)).limit(queryLimit(input) + 1);
  const page = queryPage({ rows, input, collection: "fulfillment_attempts", now: context.now, position: (row) => ({ time: row.attempt.startedAt, id: row.attempt.id }) });
  return { ...page, items: page.items.map(({ attempt }) => ({ ...attemptRecord(attempt), reason: attempt.reason })) };
}


function attemptRecord(row: typeof attempts.$inferSelect): Fulfillment["attempts"][number] {
  return { id: row.id, startedAt: row.startedAt, endedAt: row.endedAt, actorId: row.actorId,
    outcome: row.outcome as Fulfillment["attempts"][number]["outcome"], code: row.code };
}

export async function readEffectPayment({ input, context }: { input: FulfillmentQueryInput; context: BillingReadContext }) {
  const row = await context.db.select({ fact: facts, purchase: purchases }).from(facts).innerJoin(purchases, eq(purchases.id, facts.purchaseId))
    .where(and(eq(facts.id, input.paymentFactId!), queryScopeCondition({ scope: input.scope, columns: purchases }))).get();
  if (!row) {
    return null;
  }
  const paid = row.fact.status === "paid" ? row.fact : await context.db.select().from(facts)
    .where(and(eq(facts.purchaseId, row.purchase.id), eq(facts.coverageKey, row.fact.coverageKey), eq(facts.status, "paid")))
    .orderBy(desc(facts.occurredAt), desc(facts.id)).get();
  if (!paid) {
    return { purchase: toPurchase(row.purchase), paid: null };
  }
  return { purchase: toPurchase(row.purchase), paid: paid.fact };
}

function fulfillmentFilters(input: FulfillmentQueryInput) {
  return [
    input.fulfillmentId ? eq(fulfillments.id, input.fulfillmentId) : undefined,
    input.sourceId ? eq(fulfillments.sourceId, input.sourceId) : undefined,
    input.sourceKind ? eq(fulfillments.sourceKind, input.sourceKind) : undefined,
    input.packageRef ? and(eq(fulfillments.packageId, input.packageRef.id), eq(fulfillments.packageRevision, input.packageRef.revision)) : undefined,
    input.effectId ? eq(fulfillments.effectId, input.effectId) : undefined,
    input.status ? eq(fulfillments.status, input.status) : undefined, input.code ? eq(fulfillments.code, input.code) : undefined,
  ];
}

async function fulfillmentAttemptHistory({ fulfillmentIds, context }: {
  fulfillmentIds: string[]; context: BillingReadContext;
}) {
  const history = new Map<string, { count: number; last: Fulfillment["attempts"][number] | null }>();
  for (const ids of chunk({ items: fulfillmentIds, size: ROOT_BATCH_SIZE })) {
    const ranked = context.db.select({ ...getTableColumns(attempts), rank: sql<number>`row_number() over (partition by ${attempts.fulfillmentId} order by ${attempts.startedAt} desc, ${attempts.id} desc)`.as("rank") })
      .from(attempts).where(inArray(attempts.fulfillmentId, ids)).as("ranked_attempts");
    const [totals, latest] = await Promise.all([
      context.db.select({ id: attempts.fulfillmentId, total: count() }).from(attempts).where(inArray(attempts.fulfillmentId, ids)).groupBy(attempts.fulfillmentId),
      context.db.select().from(ranked).where(eq(ranked.rank, 1)),
    ]);
    for (const total of totals) {
      history.set(total.id, { count: total.total, last: null });
    }
    for (const attempt of latest) {
      const item = history.get(attempt.fulfillmentId);
      if (item) {
        item.last = attemptRecord(attempt);
      }
    }
  }
  return history;
}
