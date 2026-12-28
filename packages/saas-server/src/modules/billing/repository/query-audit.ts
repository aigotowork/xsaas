/** @aiPurpose Read immutable billing events in sequence order with explicit recorded/occurred time semantics. */
import "server-only";
import { and, desc, eq, sql } from "drizzle-orm";
import { billingEventTable as events } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { BillingReadContext } from "./read-context";
import { targetFromRow } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { type BillingAuditQuery } from "@xsaas/saas-server/modules/billing/schemas/console/workbench.ts";
import { queryCursorCondition, queryScopeCondition, queryTimeCondition } from "./query-conditions";
import { queryLimit, queryPage, queryWindow } from "@xsaas/saas-server/modules/billing/queries/common.ts";

/** @aiPurpose Page one row per durable process event. @aiUsage Staff audit; sequence is the order, timestamps are evidence. */
export async function queryBillingAudit({
  input: raw,
  context,
}: {
  input: BillingAuditQuery;
  context: BillingReadContext;
}) {
  const input = raw;
  const { db, now } = context;
  const collection = "billing_audit";
  const objectColumn =
    input.object?.kind === "operation"
      ? events.operationId
      : input.object?.kind === "fulfillment"
        ? events.fulfillmentId
        : events.grantId;
  const rows = await db
    .select()
    .from(events)
    .where(
      and(
        queryScopeCondition({ scope: input.scope, columns: events }),
        queryTimeCondition({
          column:
            input.timeField === "recorded"
              ? events.createdAt
              : events.occurredAt,
          time: queryWindow({ input, now }),
        }),
        queryCursorCondition({
          input,
          collection,
          order: events.sequence,
          id: events.eventId,
        }),
        input.actorId ? eq(events.actorId, input.actorId) : undefined,
        input.actorKind ? eq(events.actorKind, input.actorKind) : undefined,
        input.action ? eq(events.type, input.action) : undefined,
        input.sourceId ? eq(events.sourceId, input.sourceId) : undefined,
        input.object ? eq(objectColumn, input.object.id) : undefined,
        input.outcome
          ? sql`json_extract(${events.change}, '$.kind') = ${input.outcome}`
          : undefined,
      ),
    )
    .orderBy(desc(events.sequence), desc(events.eventId))
    .limit(queryLimit(input) + 1);
  const mapped = rows.map((row) => ({ ...row, target: targetFromRow(row) }));
  return queryPage({
    rows: mapped,
    input,
    collection,
    position: (row) => ({ time: row.sequence, id: row.eventId }),
    now,
    limitations: ["one_row_per_event", "reviews_are_separate_records"],
  });
}
