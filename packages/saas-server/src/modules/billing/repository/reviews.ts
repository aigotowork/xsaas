/** @aiPurpose Persist append-only staff review receipts and their bounded source facts. */
import "server-only";
import { and, desc, eq, or } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingReviewTable as reviews } from "@xsaas/saas-server/modules/billing/storage/billing-review-schema.ts";
import { billingEventTable as events, billingFulfillmentTable as fulfillments, billingFulfillmentAttemptTable as attempts, billingOperationTable as operations, billingPaymentFactTable as facts, billingPurchaseTable as purchases } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingReviewRepo } from "./contracts";
import { targetFields, targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingReviewQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";
import type { BillingReviewObject, BillingReviewRecord, BillingReviewSubject } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import type { BillingReadContext } from "./read-context";

export function createBillingReviewRepo({ db }: { db: DrizzleD1Database }): BillingReviewRepo {
  return {
    async readCommand({ actorId, requestKey }) {
      const row = await db.select().from(reviews).where(and(eq(reviews.actorId, actorId), eq(reviews.requestKey, requestKey))).get();
      return row ? { parameters: row.parameters, record: toReview(row) } : null;
    },
    async append({ command, actorId, target, parameters, now }) {
  await db
    .insert(reviews)
    .values({
      ...targetFields(target),
      subjectKind: command.subject.kind,
      subjectId: command.subject.id,
      actorId,
      requestKey: command.requestKey,
      parameters,
      reason: command.reason,
      decision: command.decision,
      result: command.result,
      linkedActionKind: command.linkedAction?.kind ?? null,
      linkedActionId: command.linkedAction?.id ?? null,
      createdAt: now,
    })
    .onConflictDoNothing({ target: [reviews.actorId, reviews.requestKey] });
    },
    async hasLinkedAction({ command, object }) {
      const action = command.linkedAction;
      if (!action) { return true; }
      if (action.kind === "fulfillment_attempt") {
      const attempt = await db
        .select({ id: attempts.id })
        .from(attempts)
        .where(
          and(
            eq(attempts.id, action.id),
            eq(attempts.fulfillmentId, command.subject.id),
          ),
        )
        .get();
      return Boolean(attempt);
  }
  else {
      const event = await db
        .select({ id: events.eventId })
        .from(events)
        .where(
          and(
            eq(events.eventId, action.id),
            eq(events.scopeKey, targetFields(object.target).scopeKey),
            command.subject.kind === "operation"
              ? eq(events.operationId, command.subject.id)
              : command.subject.kind === "fulfillment"
                ? eq(events.fulfillmentId, command.subject.id)
                : or(
                    eq(events.sourceId, object.sourceId ?? ""),
                    eq(events.correlationId, object.sourceId ?? ""),
                  ),
          ),
        )
        .get();
      return Boolean(event);
    }
    },
    getObject: ({ subject }) => getBillingReviewObject({ subject, context: { db, now: 0 } }),
    list: ({ input, now }) => queryBillingReviews({ input, context: { db, now } }),
  };
}
/** @aiPurpose Page recorded decisions independently of domain process events. @aiUsage Subject detail or review audit. */
async function queryBillingReviews({
  input: raw,
  context,
}: {
  input: BillingReviewQuery;
  context: BillingReadContext;
}) {
  const input = raw;
  const { db, now } = context;
  const collection = "billing_reviews";
  const rows = await db
    .select()
    .from(reviews)
    .where(
      and(
        queryScopeCondition({ scope: input.scope, columns: reviews }),
        queryTimeCondition({
          column: reviews.createdAt,
          time: queryWindow({ input, now }),
        }),
        queryCursorCondition({
          input,
          collection,
          order: reviews.createdAt,
          id: reviews.id,
        }),
        input.subject
          ? and(
              eq(reviews.subjectKind, input.subject.kind),
              eq(reviews.subjectId, input.subject.id),
            )
          : undefined,
        input.actorId ? eq(reviews.actorId, input.actorId) : undefined,
        input.decision ? eq(reviews.decision, input.decision) : undefined,
      ),
    )
    .orderBy(desc(reviews.createdAt), desc(reviews.id))
    .limit(queryLimit(input) + 1);
  return queryPage({
    rows: rows.map(toReview),
    input,
    collection,
    position: (row) => ({ time: row.createdAt, id: row.id }),
    now,
    limitations: ["review_decisions_only", "review_does_not_change_exception"],
  });
}

/** @aiPurpose Load the exact durable subject and its original scope. @aiUsage Review context; this read never starts recovery. */
async function getBillingReviewObject({
  subject: raw,
  context,
}: {
  subject: BillingReviewSubject;
  context: BillingReadContext;
}): Promise<BillingReviewObject | null> {
  const subject = raw;
  const { db } = context;
  if (subject.kind === "fulfillment") {
    const row = await db
      .select()
      .from(fulfillments)
      .where(eq(fulfillments.id, subject.id))
      .get();
    return row
      ? {
          subject,
          target: targetFromRow(row),
          sourceId: row.sourceId,
          status: row.status,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          occurredAt: null,
          dueAt: row.dueAt,
          nextAttemptAt: row.nextAttemptAt,
          processedAt: null,
          code: row.code,
          requiresReview: null,
          evidence: null,
          providerObjectId: null,
        }
      : null;
  }
  if (subject.kind === "operation") {
    const row = await db
      .select()
      .from(operations)
      .where(eq(operations.operationId, subject.id))
      .get();
    return row
      ? {
          subject,
          target: targetFromRow(row),
          sourceId: row.correlationId,
          status: row.state,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
          occurredAt: null,
          dueAt: null,
          nextAttemptAt: null,
          processedAt: null,
          code: null,
          requiresReview: null,
          evidence: row.evidence,
          providerObjectId: null,
        }
      : null;
  }
  const row = await db
    .select({ fact: facts, purchase: purchases })
    .from(facts)
    .innerJoin(purchases, eq(purchases.id, facts.purchaseId))
    .where(eq(facts.id, subject.id))
    .get();
  return row
    ? {
        subject,
        target: targetFromRow(row.purchase),
        sourceId: row.purchase.id,
        status: row.fact.status,
        createdAt: row.fact.createdAt,
        updatedAt: row.fact.processedAt ?? row.fact.createdAt,
        occurredAt: row.fact.occurredAt,
        dueAt: null,
        nextAttemptAt: row.fact.nextAttemptAt,
        processedAt: row.fact.processedAt,
        code: null,
        requiresReview: row.fact.fact.reversal?.requiresReview ?? false,
        evidence: null,
        providerObjectId: row.fact.objectId,
      }
    : null;
}

function toReview(row: ReviewRow): BillingReviewRecord {
  return { id: row.id, target: targetFromRow(row), actorId: row.actorId, createdAt: row.createdAt,
    subject: { kind: row.subjectKind as BillingReviewRecord["subject"]["kind"], id: row.subjectId },
    requestKey: row.requestKey, reason: row.reason, decision: row.decision as BillingReviewRecord["decision"], result: row.result,
    ...(row.linkedActionKind && row.linkedActionId ? { linkedAction: {
      kind: row.linkedActionKind as NonNullable<BillingReviewRecord["linkedAction"]>["kind"], id: row.linkedActionId,
    } } : {}),
  };
}

type ReviewRow = typeof reviews.$inferSelect;
