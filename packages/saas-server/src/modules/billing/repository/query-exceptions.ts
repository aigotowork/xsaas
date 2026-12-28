/** @aiPurpose Page exception roots using the canonical investigation selectors without recovery side effects. */
import "server-only";
import { and, desc, eq, inArray, isNull, lte, sql } from "drizzle-orm";
import { billingFulfillmentTable as fulfillments, billingOperationTable as operations, billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingReadContext } from "./read-context";
import { targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";

import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingExceptionQuery, BillingException } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import type { ExceptionRule } from "@xsaas/saas-server/modules/billing/queries/exceptions/selector.ts";

/** @aiPurpose List one declared exception population. @aiUsage Staff wrappers only; time filters use recorded creation time. */
export async function queryBillingExceptions({
  input: raw,
  context, rule,
}: {
  input: BillingExceptionQuery;
  context: BillingReadContext; rule: ExceptionRule;
}) {
  const input = raw;
  const { db, now } = context;
  const collection = `exceptions:${input.category}`;
  const limit = queryLimit(input) + 1;
  let records: BillingException[];
  if (rule.source === "fulfillment") {
    const rows = await db
      .select()
      .from(fulfillments)
      .where(
        and(
          queryScopeCondition({ scope: input.scope, columns: fulfillments }),
          queryTimeCondition({
            column: fulfillments.createdAt,
            time: queryWindow({ input, now }),
          }),
          queryCursorCondition({
            input,
            collection,
            order: fulfillments.createdAt,
            id: fulfillments.id,
          }),
          inArray(fulfillments.status, rule.statuses),
          lte(fulfillments.dueAt, rule.dueBefore),
        ),
      )
      .orderBy(desc(fulfillments.createdAt), desc(fulfillments.id))
      .limit(limit);
    records = rows.map((row) => ({
      category: input.category,
      subject: { kind: "fulfillment", id: row.id },
      target: targetFromRow(row),
      sourceId: row.sourceId,
      status: row.status,
      code: row.code,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      dueAt: row.dueAt,
      nextAttemptAt: row.nextAttemptAt,
      occurredAt: null,
      definition: { id: row.packageId, revision: row.packageRevision },
      nextStep: "fulfillment_detail",
    }));
  } else if (rule.source === "payment") {
    const rows = await db
      .select({ fact: facts, purchase: purchases })
      .from(facts)
      .innerJoin(purchases, eq(purchases.id, facts.purchaseId))
      .where(
        and(
          queryScopeCondition({ scope: input.scope, columns: purchases }),
          queryTimeCondition({
            column: facts.createdAt,
            time: queryWindow({ input, now }),
          }),
          queryCursorCondition({
            input,
            collection,
            order: facts.createdAt,
            id: facts.id,
          }),
          inArray(facts.status, rule.statuses),
          lte(facts.createdAt, rule.recordedBefore),
          rule.unprocessed ? isNull(facts.processedAt) : undefined,
          rule.requiresReview
            ? sql`json_extract(${facts.fact}, '$.reversal.requiresReview') = 1`
            : undefined,
        ),
      )
      .orderBy(desc(facts.createdAt), desc(facts.id))
      .limit(limit);
    records = rows.map(({ fact, purchase }) => ({
      category: input.category,
      subject: { kind: "payment", id: fact.id },
      target: targetFromRow(purchase),
      sourceId: purchase.id,
      status: fact.status,
      code: rule.requiresReview
        ? "reversal_requires_review"
        : "processing_delayed",
      createdAt: fact.createdAt,
      updatedAt: fact.processedAt ?? fact.createdAt,
      dueAt: null,
      nextAttemptAt: fact.nextAttemptAt,
      occurredAt: fact.occurredAt,
      definition: {
        id: purchase.productId,
        revision: purchase.productRevision,
      },
      nextStep: "payment_detail",
    }));
  } else {
    const rows = await db
      .select()
      .from(operations)
      .where(
        and(
          queryScopeCondition({ scope: input.scope, columns: operations }),
          queryTimeCondition({
            column: operations.createdAt,
            time: queryWindow({ input, now }),
          }),
          queryCursorCondition({
            input,
            collection,
            order: operations.createdAt,
            id: operations.operationId,
          }),
          inArray(operations.state, rule.statuses),
          lte(operations.updatedAt, rule.updatedBefore),
        ),
      )
      .orderBy(desc(operations.createdAt), desc(operations.operationId))
      .limit(limit);
    records = rows.map((row) => ({
      category: input.category,
      subject: { kind: "operation", id: row.operationId },
      target: targetFromRow(row),
      sourceId: row.correlationId,
      status: row.state,
      code: null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      dueAt: null,
      nextAttemptAt: null,
      occurredAt: null,
      definition: { id: row.meterId, revision: row.meterRevision },
      nextStep: "trusted_executor",
    }));
  }
  return queryPage({
    rows: records,
    input,
    collection,
    position: (row) => ({ time: row.createdAt, id: row.subject.id }),
    now,
    limitations: [
      "persisted_facts_only",
      "recorded_time_window",
      "review_does_not_change_exception",
    ],
  });
}
