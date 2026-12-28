/** @aiPurpose Present native purchases and legacy subscription mirrors with explicit provenance. */
import "server-only";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { teamTable } from "@xsaas/app/db/schema.ts";

import type { BillingReadContext } from "./read-context";
import { targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { SubscriptionQueryInput, SubscriptionQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";

/** @aiPurpose Present source-labelled subscriptions without inventing historical associations. @aiUsage Treat native payment status and legacy subscription status separately. */
export async function listAdminSubscriptions({ input, context }: { input: SubscriptionQueryInput; context: BillingReadContext }) {
  const limit = queryLimit(input);
  const time = queryWindow({ input, now: context.now });
  const [native, legacy] = await Promise.all([
    readNativeSubscriptions({ input, context, time, limit }),
    readLegacySubscriptions({ input, context, time, limit }),
  ]);
  const items: SubscriptionQueryRecord[] = [
    ...native.map((row): SubscriptionQueryRecord => ({
      id: `native:${row.id}`, source: "native_purchase", target: targetFromRow(row),
      subscriptionId: row.subscriptionId!, subscriptionItemId: row.subscriptionItemId, customerId: row.customerId,
      status: row.status, productRef: { id: row.productId, revision: row.productRevision }, purchaseId: row.id,
      interval: row.bindingSnapshot.verifiedPrice.interval ?? null, accessExpiresAt: null, cancelAt: row.cancelAt, cancelAtPeriodEnd: null,
      providerScope: { provider: "stripe", accountId: row.accountId, mode: row.providerMode as "test" | "live" }, createdAt: row.createdAt,
    })),
    ...legacy.map((row): SubscriptionQueryRecord => ({
      id: `legacy:${row.id}`, source: "legacy_team_subscription", target: { workspaceId: row.id },
      subscriptionId: row.stripeSubscriptionId!, subscriptionItemId: null, customerId: row.stripeCustomerId,
      status: row.subscriptionStatus, productRef: null, purchaseId: null, interval: row.subscriptionInterval,
      accessExpiresAt: row.planExpiresAt?.getTime() ?? null, cancelAt: null, cancelAtPeriodEnd: row.cancelAtPeriodEnd === 1,
      providerScope: null, createdAt: row.createdAt.getTime(),
    })),
  ];
  items.sort((left, right) => right.createdAt - left.createdAt || (left.id < right.id ? 1 : left.id > right.id ? -1 : 0));
  const limitations = [
    ...(input.source !== "legacy" ? ["native_status_is_payment_projection", "subscription_history_not_mirrored"] : []),
    ...(input.source !== "native" ? ["legacy_provider_scope_unverified", "legacy_historical_product_unknown"] : []),
    ...(!input.source || input.source === "all" ? ["sources_not_deduplicated"] : []),
  ];
  return queryPage({ rows: items, input, collection: "subscriptions", now: context.now,
    position: (row) => ({ time: row.createdAt, id: row.id }),
    limitations });
}

async function readNativeSubscriptions({ input, context, time, limit }: SubscriptionReadInput) {
  const nativeId = sql<string>`'native:' || ${purchases.id}`;
  return input.source === "legacy" ? [] : context.db.select().from(purchases).where(and(
      isNotNull(purchases.subscriptionId), queryScopeCondition({ scope: input.scope, columns: purchases }),
      input.subscriptionId ? eq(purchases.subscriptionId, input.subscriptionId) : undefined,
      input.customerId ? eq(purchases.customerId, input.customerId) : undefined,
      input.status ? eq(purchases.status, input.status) : undefined,
      input.subscriptionId || input.customerId ? undefined : queryTimeCondition({ column: purchases.createdAt, time }),
      queryCursorCondition({ input, collection: "subscriptions", order: purchases.createdAt, id: nativeId }),
    )).orderBy(desc(purchases.createdAt), desc(nativeId)).limit(limit + 1);
}

async function readLegacySubscriptions({ input, context, time, limit }: SubscriptionReadInput) {
  const legacyId = sql<string>`'legacy:' || ${teamTable.id}`;
  const legacyTime = sql<number>`${teamTable.createdAt} * 1000`;
  const legacyScope = input.scope.kind === "platform" ? undefined : eq(teamTable.id,
    input.scope.kind === "workspace" ? input.scope.workspaceId : input.scope.target.workspaceId);
  const resourceOnly = input.scope.kind === "target" && Boolean(input.scope.target.resource);
  return input.source === "native" || resourceOnly ? [] : context.db.select().from(teamTable).where(and(
      isNotNull(teamTable.stripeSubscriptionId), legacyScope,
      input.subscriptionId ? eq(teamTable.stripeSubscriptionId, input.subscriptionId) : undefined,
      input.customerId ? eq(teamTable.stripeCustomerId, input.customerId) : undefined,
      input.status ? eq(teamTable.subscriptionStatus, input.status) : undefined,
      input.subscriptionId || input.customerId ? undefined : and(sql`${legacyTime} >= ${time.from}`, sql`${legacyTime} < ${time.until}`),
      queryCursorCondition({ input, collection: "subscriptions", order: legacyTime, id: legacyId }),
    )).orderBy(desc(legacyTime), desc(legacyId)).limit(limit + 1);
}

interface SubscriptionReadInput {
  input: SubscriptionQueryInput; context: BillingReadContext; time: ReturnType<typeof queryWindow>; limit: number;
}
