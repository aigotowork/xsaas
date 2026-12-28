/** @aiPurpose Recheck immutable source authority in the same Ledger funding batch. */
import "server-only";
import type { GrantSourceInput } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { promotionRecipientGuard } from "./eligibility";
import type { BillingStatement as Statement } from "./statements";
const PURCHASE_GRANT_ELIGIBILITY = `(status = 'paid' AND ("cancelAt" IS NULL OR "cancelAt" > ?))
  OR (status = 'canceled' AND ? = 1 AND "cancelAt" > ?)`;
const UNREVERSED_EFFECT_COVERAGE = `NOT EXISTS (
  SELECT 1 FROM billing_payment_fact reversal WHERE reversal."purchaseId" = billing_purchase.id
    AND reversal.status IN ('refunded', 'disputed') AND reversal."coverageStart" <= ?
    AND (reversal."coverageEnd" IS NULL OR reversal."coverageEnd" > ?))`;
function promotionSourceGuard(input: GrantSourceInput): Statement {
  return { query: `"scopeKey" = ? AND "requestKey" = ?
    AND "workspaceId" = ? AND "resourceKind" IS ? AND "resourceId" IS ?
    AND NOT EXISTS (SELECT 1 FROM billing_commerce_request closed WHERE closed."scopeKey" = ? AND closed."requestKey" IN (?, ?))
    AND EXISTS (SELECT 1 FROM billing_fulfillment effect WHERE effect.id = ? AND effect."sourceKind" = 'promotion'
      AND effect."sourceId" = ? AND effect."scopeKey" = ? AND effect."effectKey" = ? AND effect.status <> 'canceled')`,
  values: [PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey({ rewardId: input.sourceId, phase: "grant" }),
    input.target.workspaceId, input.target.resource?.kind ?? null, input.target.resource?.id ?? null,
    PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey({ rewardId: input.sourceId, phase: "revoke" }),
    promotionSourceRequestKey({ rewardId: input.sourceId, phase: "hold" }),
    input.fulfillmentId ?? null, input.sourceId, targetKey(input.target), input.sourceKey] };
}

export function sourceFundingFence(input: GrantSourceInput): { read: Statement; write: Statement } | null {
  if (input.sourceKind === "promotion") {
    const source = promotionSourceGuard(input);
    const recipient = promotionRecipientGuard({ target: input.target });
    return { read: { ...source, query: "SELECT id FROM billing_commerce_request WHERE " + source.query },
      write: { query: "UPDATE billing_commerce_request SET \"createdAt\" = \"createdAt\" WHERE " + source.query + " AND (" + recipient.query + ")",
        values: [...(source.values ?? []), ...(recipient.values ?? [])] } };
  }
  if (input.sourceKind !== "purchase" && input.sourceKind !== "subscription") {
    return null;
  }
  const latestStart = Math.max(...input.effects.map((effect) => effect.startsAt));
  const effectStarts = [...new Set(input.effects.map((effect) => effect.startsAt))];
  const eligibility = "(" + PURCHASE_GRANT_ELIGIBILITY + ") AND " + effectStarts.map(() => UNREVERSED_EFFECT_COVERAGE).join(" AND ");
  const values = [input.sourceId, targetKey(input.target), latestStart, input.effects.every((effect) => effect.kind === "credit") ? 1 : 0, latestStart,
    ...effectStarts.flatMap((startsAt) => [startsAt, startsAt])];
  const where = ' WHERE id = ? AND "scopeKey" = ? AND ' + eligibility;
  return { read: { query: "SELECT id FROM billing_purchase" + where, values }, write: { query: "UPDATE billing_purchase SET status = status" + where, values } };
}
