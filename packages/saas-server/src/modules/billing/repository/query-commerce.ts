/** @aiPurpose Read scoped purchase roots with bounded child aggregates and indexed payment links. */
import "server-only";
import { and, count, desc, eq, inArray, sql, type SQL } from "drizzle-orm";
import { billingFulfillmentTable as deliveries, billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { chunk } from "@xsaas/saas-server/runtime/utils/async/chunk.ts";
import { getActiveMembershipSql } from "@xsaas/saas-server/modules/teams/repository/index.ts";

import { toBillingPurchase as toPurchase } from "./purchase";
import type { BillingReadContext } from "./read-context";
import { emptyFulfillmentCounts } from "@xsaas/saas-server/modules/billing/commerce/fulfillment-summary.ts";
import { paymentBindingField, paymentFactField } from "@xsaas/saas-server/modules/billing/storage/billing-provider-fields.ts";
import type { BillingProviderLookup, PaymentFactQueryInput, PaymentFactQueryRecord, PurchaseQueryInput, PurchaseQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";

const ROOT_BATCH_SIZE = 40;

/** @aiPurpose Read one original purchase per root row with grouped child facts. @aiUsage Authorize staff before supplying validated scope and filters. */
export async function listAdminPurchases({ input, context }: { input: PurchaseQueryInput; context: BillingReadContext }) {
  const limit = queryLimit(input);
  const rows = await context.db.select({ purchase: purchases, actorEmail: userTable.email, workspaceName: teamTable.name }).from(purchases)
    .leftJoin(userTable, eq(userTable.id, purchases.actorId)).leftJoin(teamTable, eq(teamTable.id, purchases.workspaceId))
    .where(and(queryScopeCondition({ scope: input.scope, columns: purchases }),
      input.purchaseId ? eq(purchases.id, input.purchaseId) : input.provider && !input.time ? undefined : queryTimeCondition({ column: purchases.createdAt, time: queryWindow({ input, now: context.now }) }),
      input.productRef ? and(eq(purchases.productId, input.productRef.id), eq(purchases.productRevision, input.productRef.revision)) : undefined,
      input.status ? eq(purchases.status, input.status) : undefined,
      input.actorEmail ? eq(userTable.email, input.actorEmail) : undefined,
      input.memberEmail ? inArray(purchases.workspaceId, context.db.select({ id: teamMembershipTable.teamId }).from(teamMembershipTable)
        .innerJoin(userTable, eq(userTable.id, teamMembershipTable.userId)).innerJoin(teamTable, eq(teamTable.id, teamMembershipTable.teamId))
        .where(and(eq(userTable.email, input.memberEmail), getActiveMembershipSql({ now: new Date(context.now) })))) : undefined,
      input.provider ? purchaseProviderCondition({ provider: input.provider, context }) : undefined,
      queryCursorCondition({ input, collection: "purchases", order: purchases.createdAt, id: purchases.id })))
    .orderBy(desc(purchases.createdAt), desc(purchases.id)).limit(limit + 1);
  const summaries = new Map<string, PurchaseQueryRecord>();
  for (const row of rows.slice(0, limit)) {
    summaries.set(row.purchase.id, { purchase: toPurchase(row.purchase), actorEmail: row.actorEmail, workspaceName: row.workspaceName,
      fulfillments: emptyFulfillmentCounts(), reviewRequired: false, paymentProcessingPending: false });
  }
  await fillPurchaseSummaries({ summaries, context });
  const page = queryPage({ rows, input, collection: "purchases", now: context.now, position: (row) => ({ time: row.purchase.createdAt, id: row.purchase.id }),
    limitations: input.provider ? ["only_persisted_provider_links", "legacy_provider_scope_unverified"] : [] });
  return { ...page, items: page.items.map((row) => summaries.get(row.purchase.id)!) };
}

/** @aiPurpose Page persisted provider facts under an original purchase. @aiUsage Filters use occurrence time; pages use local record time. */
export async function listAdminPaymentFacts({ input, context }: { input: PaymentFactQueryInput; context: BillingReadContext }) {
  const rows = await context.db.select({ fact: facts }).from(facts).innerJoin(purchases, eq(purchases.id, facts.purchaseId))
    .where(and(eq(facts.purchaseId, input.purchaseId), queryScopeCondition({ scope: input.scope, columns: purchases }),
      input.coverageKey ? eq(facts.coverageKey, input.coverageKey) : undefined, input.status ? eq(facts.status, input.status) : undefined,
      input.time ? queryTimeCondition({ column: facts.occurredAt, time: input.time }) : undefined,
      queryCursorCondition({ input, collection: "payment_facts", order: facts.createdAt, id: facts.id })))
    .orderBy(desc(facts.createdAt), desc(facts.id)).limit(queryLimit(input) + 1);
  const page = queryPage({ rows, input, collection: "payment_facts", now: context.now, position: (row) => ({ time: row.fact.createdAt, id: row.fact.id }),
    limitations: ["provider_history_not_mirrored", "cash_amount_not_available"] });
  return { ...page, items: page.items.map(({ fact }): PaymentFactQueryRecord => ({ id: fact.id, purchaseId: fact.purchaseId, fact: fact.fact,
    createdAt: fact.createdAt, processedAt: fact.processedAt, nextAttemptAt: fact.nextAttemptAt })) };
}

function purchaseProviderCondition({ provider, context }: { provider: BillingProviderLookup; context: BillingReadContext }): SQL | undefined {
  const { db } = context;
  const scope = and(eq(purchases.provider, provider.provider), eq(purchases.accountId, provider.accountId), eq(purchases.providerMode, provider.mode));
  switch (provider.kind) {
    case "session": return and(scope, eq(purchases.checkoutSessionId, provider.id));
    case "customer": return and(scope, eq(purchases.customerId, provider.id));
    case "subscription": return and(scope, eq(purchases.subscriptionId, provider.id));
    case "item": return and(scope, eq(purchases.subscriptionItemId, provider.id));
    case "price":
    case "product": return and(scope, eq(paymentBindingField({ column: purchases.bindingSnapshot, kind: provider.kind }), provider.id));
    default: {
      const field = provider.kind === "event" ? sql<string>`${facts.eventId}` : paymentFactField({ column: facts.fact, kind: provider.kind });
      return and(scope, inArray(purchases.id, db.select({ purchaseId: facts.purchaseId }).from(facts)
        .where(and(eq(facts.provider, provider.provider), eq(facts.accountId, provider.accountId), eq(facts.providerMode, provider.mode), eq(field, provider.id)))));
    }
  }
}

async function fillPurchaseSummaries({ summaries, context }: {
  summaries: Map<string, PurchaseQueryRecord>; context: BillingReadContext;
}): Promise<void> {
  for (const ids of chunk({ items: [...summaries.keys()], size: ROOT_BATCH_SIZE })) {
    const [counts, payments] = await Promise.all([
      context.db.select({ sourceId: deliveries.sourceId, status: deliveries.status, total: count() }).from(deliveries)
        .where(and(inArray(deliveries.sourceId, ids), eq(deliveries.sourceKind, "purchase"))).groupBy(deliveries.sourceId, deliveries.status),
      context.db.select({ purchaseId: facts.purchaseId,
        review: sql<number>`max(coalesce(json_extract(${facts.fact}, '$.reversal.requiresReview'), 0))`,
        pending: sql<number>`max(case when ${facts.status} = 'paid' and ${facts.processedAt} is null then 1 else 0 end)`,
      }).from(facts).where(inArray(facts.purchaseId, ids)).groupBy(facts.purchaseId),
    ]);
    for (const row of counts) {
      const item = summaries.get(row.sourceId);
      if (item && Object.hasOwn(item.fulfillments, row.status)) {
        item.fulfillments[row.status as keyof typeof item.fulfillments] = row.total;
      }
    }
    for (const row of payments) {
      const item = summaries.get(row.purchaseId);
      if (item) {
        item.reviewRequired = row.review === 1;
        item.paymentProcessingPending = row.pending === 1;
      }
    }
  }
}
