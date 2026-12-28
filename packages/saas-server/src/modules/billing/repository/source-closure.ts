/** @aiPurpose Compose permanent promotion source receipts into the financial decision's own D1 batch. */
import "server-only";
import { sql } from "drizzle-orm";
import type { DrizzleD1Database } from "drizzle-orm/d1";
import { billingCommerceRequestTable as requests } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { canonical, targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { BillingStatement as Statement } from "./statements";
import type { GrantFromSourceInput, RevokeFromSourceInput } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";

/** @aiPurpose Keep ordinary source commands and atomic financial closure on the same permanent keys and parameters. */
export function promotionSourceReceiptValues({ source, target, phase, now }: RevokeFromSourceInput & {
  phase: "owner" | "hold" | "revoke"; now: number;
}) {
  return { ...targetFields(target), scopeKey: PROMOTION_SOURCE_SCOPE_KEY,
    requestKey: promotionSourceRequestKey({ rewardId: source.rewardId, phase }),
    parameters: canonical(phase === "owner" ? target : { source, target }), createdAt: now };
}

/** @aiPurpose Close a positively selected original source only after the immediately preceding acceptance CAS changed one row.
 * @aiUsage Selection yields at most one { rewardId, required, valid } row; missing required authority must have valid=0.
 * @aiBehavior Matching existing receipts preserve changes()=1; a conflict violates parameters NOT NULL and rolls back the caller's batch. */
export function buildPromotionSourceClosure({ db, selection, input, phase, now }: {
  db: DrizzleD1Database; selection: Statement; input: Omit<GrantFromSourceInput, "source">;
  phase: "hold" | "revoke"; now: number;
}): Statement[] {
  const source = { kind: "promotion" as const, rewardId: "" };
  const closure = promotionSourceReceiptValues({ source, target: input.target, phase, now });
  const expectedClosure = sql`json_set(${closure.parameters}, '$.source.rewardId', selected."rewardId")`;
  const exactTarget = sql`existing."workspaceId" IS ${input.target.workspaceId}
    AND existing."resourceKind" IS ${input.target.resource?.kind ?? null} AND existing."resourceId" IS ${input.target.resource?.id ?? null}`;
  const validReceipts = sql`NOT EXISTS (SELECT 1 FROM billing_commerce_request existing
    WHERE existing."scopeKey" = ${PROMOTION_SOURCE_SCOPE_KEY}
      AND existing."requestKey" = json_set(${promotionSourceRequestKey({ rewardId: "", phase: "grant" })}, '$[1]', selected."rewardId")
      AND (NOT (${exactTarget}) OR json_extract(existing.parameters, '$.input') IS NOT
        json_set(${canonical({ ...input, source })}, '$.source.rewardId', selected."rewardId")))
    AND NOT EXISTS (SELECT 1 FROM billing_commerce_request existing
      WHERE existing."scopeKey" = ${PROMOTION_SOURCE_SCOPE_KEY} AND existing."requestKey" IN (
        json_set(${promotionSourceRequestKey({ rewardId: "", phase: "hold" })}, '$[1]', selected."rewardId"),
        json_set(${promotionSourceRequestKey({ rewardId: "", phase: "revoke" })}, '$[1]', selected."rewardId"))
      AND (NOT (${exactTarget}) OR existing.parameters IS NOT ${expectedClosure}))`;
  return (["owner", phase] as const).map((receiptPhase) => {
    const record = promotionSourceReceiptValues({ source, target: input.target, phase: receiptPhase, now });
    const parameters = receiptPhase === "owner" ? sql`${record.parameters}` : expectedClosure;
    const insert = db.insert(requests).values({ ...record,
      requestKey: sql`json_set(${record.requestKey}, '$[1]', selected."rewardId")`,
      parameters: sql`CASE WHEN selected.valid = 1 AND ${validReceipts} THEN ${parameters} ELSE NULL END`,
    }).toSQL();
    const start = insert.sql.indexOf(" values (");
    if (start < 0 || !insert.sql.endsWith(")")) {
      throw new Error("promotion_source_closure_insert_shape");
    }
    return { query: `WITH selected AS (${selection.query})
      ${insert.sql.slice(0, start)} SELECT ${insert.sql.slice(start + " values (".length, -1)}
      FROM selected WHERE changes() = 1 AND selected.required = 1
      ON CONFLICT("scopeKey", "requestKey") DO UPDATE SET parameters = CASE
        WHEN billing_commerce_request."workspaceId" IS excluded."workspaceId"
          AND billing_commerce_request."resourceKind" IS excluded."resourceKind"
          AND billing_commerce_request."resourceId" IS excluded."resourceId"
          AND billing_commerce_request.parameters IS excluded.parameters
        THEN billing_commerce_request.parameters ELSE NULL END`,
    values: [...(selection.values ?? []), ...insert.params.map((value) => {
      if (typeof value !== "string" && typeof value !== "number" && value !== null) {
        throw new Error("promotion_source_closure_statement");
      }
      return value;
    })] };
  });
}
