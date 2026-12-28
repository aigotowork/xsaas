/** @aiPurpose Prove referral award, cumulative reversal and replay chronology without changing accepted financial evidence. */
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { GrantEffect, GrantFromSourceInput } from "@xsaas/saas-server/modules/billing/fulfillment/contracts.ts";
import type { ReverseFromSourceResult } from "@xsaas/saas-server/modules/billing/fulfillment/reversal-contracts.ts";
import { PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/contracts.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralSandboxEvidence, ReferralSandboxRow, ReferralSandboxRecords, ReferralSandboxStage } from "./evidence";
import { target, one, unique, json, text, integer, equal, check, selectedReceipt } from "./evidence-values";

/** @aiUsage Prove the declared waiting, issued or refund stage against original financial rows. */
export function assertStage({ evidence, stage, receipt, reward, payment, prior }: {
  evidence: ReferralSandboxEvidence; stage: ReferralSandboxStage; receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow; payment: TrustedPaymentSnapshot;
  prior?: ReferralSandboxEvidence;
}) {
  const { records } = evidence;
  const rewardId = text(reward.rewardId);
  const grants = records.grants.filter((row) => row.sourceId === rewardId);
  const fulfillments = records.fulfillments.filter((row) => row.sourceId === rewardId);
  const sources = records.sources.filter((row) => row.sourceId === rewardId);
  const sourceRequests = records.requests.filter((row) => isRewardSourceRequest({ row, rewardId }));
  unique({ rows: records.requests, key: (row) => canonical([row.scopeKey, row.requestKey]), label: "commerce_request" });
  unique({ rows: records.receipts, key: (row) => canonical([row.scopeKey, row.requestKey]), label: "ledger_receipt" });
  if (stage === "waiting") {
    assertWaitingStage({ receipt, reward, payment, grants, fulfillments, sources, sourceRequests });
    return;
  }
  assertIssuedReward({ evidence, receipt, reward, grants, fulfillments, sources, sourceRequests, canceled: stage === "full_refund" });
  if (stage === "credited") {
    assertCreditedStage({ receipt, reward, payment, grants, records, sourceRequests });
    return;
  }
  assertRefundStage({ evidence, stage, receipt, reward, payment, grants, sourceRequests, prior });
}

function isRewardSourceRequest({ row, rewardId }: { row: ReferralSandboxRow; rewardId: string }): boolean {
  if (row.scopeKey !== PROMOTION_SOURCE_SCOPE_KEY) {
    return false;
  }
  const key = json<unknown[]>(row.requestKey);
  return Array.isArray(key) && key[0] === "promotion" && key[1] === rewardId;
}

function assertWaitingStage({ receipt, reward, payment, grants, fulfillments, sources, sourceRequests }: {
  receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow; payment: TrustedPaymentSnapshot;
  grants: readonly ReferralSandboxRow[]; fulfillments: readonly ReferralSandboxRow[];
  sources: readonly ReferralSandboxRow[]; sourceRequests: readonly ReferralSandboxRow[];
}) {
  check(receipt.decision.status === "waiting" && reward.status === "pending" && receipt.reversalStatus === "none"
    && receipt.cumulativeRevokeQuantity === 0 && payment.refundedMinor === 0, "waiting_state");
  check(grants.length === 0 && fulfillments.length === 0 && sources.length === 0
    && json<unknown[]>(reward.fulfillmentIds).length === 0 && sourceRequests.length === 0, "waiting_has_grants");
}

function assertIssuedReward({ evidence: { scope, records }, receipt, reward, grants, fulfillments, sources, sourceRequests, canceled }: {
  evidence: ReferralSandboxEvidence; receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow; grants: readonly ReferralSandboxRow[];
  fulfillments: readonly ReferralSandboxRow[]; sources: readonly ReferralSandboxRow[]; sourceRequests: readonly ReferralSandboxRow[];
  canceled: boolean;
}) {
  const rewardId = text(reward.rewardId);
  check(receipt.decision.status === "eligible" && reward.status === (canceled ? "canceled" : "succeeded") && grants.length > 0, "credit_not_issued");
  check(fulfillments.length === grants.length && sources.length === grants.length, "source_chain_incomplete");
  equal({ actual: [...json<string[]>(reward.fulfillmentIds)].sort(), expected: fulfillments.map((row) => text(row.id)).sort(), label: "reward_fulfillments" });
  const owner = one(sourceRequests.filter((row) => row.requestKey === promotionSourceRequestKey({ rewardId, phase: "owner" })));
  const recipe = one(sourceRequests.filter((row) => row.requestKey === promotionSourceRequestKey({ rewardId, phase: "grant" })));
  equal({ actual: json(owner.parameters), expected: { workspaceId: scope.referrerWorkspaceId }, label: "source_owner" });
  const original = json<{ input: GrantFromSourceInput; effects: GrantEffect[] }>(recipe.parameters);
  equal({ actual: original.input, expected: { source: { kind: "promotion", rewardId }, target: { workspaceId: scope.referrerWorkspaceId },
    packageRef: { id: reward.packageId, revision: reward.packageRevision }, quantity: reward.quantity, startsAt: reward.startsAt, expiresAt: reward.expiresAt }, label: "source_original_input" });
  check(original.effects.length === grants.length && original.effects.length > 0, "source_recipe_effects");
  for (const grant of grants) {
    assertIssuedGrant({ evidence: { scope, records }, reward, grant, fulfillments, original, canceled });
  }
  for (const row of sourceRequests) {
    check(row.workspaceId === scope.referrerWorkspaceId && row.resourceKind === null && row.resourceId === null, "source_request_target");
  }
}

function assertIssuedGrant({ evidence: { scope, records }, reward, grant, fulfillments, original, canceled }: {
  evidence: ReferralSandboxEvidence; reward: ReferralSandboxRow; grant: ReferralSandboxRow;
  fulfillments: readonly ReferralSandboxRow[]; original: { input: GrantFromSourceInput; effects: GrantEffect[] }; canceled: boolean;
}) {
  const rewardId = text(reward.rewardId);
  target({ row: grant, workspaceId: scope.referrerWorkspaceId });
  check(grant.sourceKind === "promotion" && grant.kind === "credit", "unsupported_referral_effect");
  const fulfillment = one(fulfillments.filter((row) => row.grantId === grant.grantId));
  const effect = one(original.effects.filter((item) => item.key === grant.sourceKey));
  equal({ actual: json(fulfillment.effectSnapshot), expected: effect, label: "fulfillment_effect" });
  check(effect.sourceId === rewardId && effect.sourceKind === "promotion" && effect.target.workspaceId === scope.referrerWorkspaceId
    && effect.quantity === reward.quantity && effect.effect.kind === "credit_grant", "source_effect_identity");
  check(fulfillment.sourceKind === "promotion" && fulfillment.status === (canceled ? "canceled" : "succeeded") && fulfillment.workspaceId === grant.workspaceId
    && fulfillment.effectKey === grant.sourceKey && fulfillment.effectId === grant.effectId
    && grant.packageId === reward.packageId && grant.packageRevision === reward.packageRevision
    && effect.effect.id === grant.effectId && effect.effect.amount * integer(reward.quantity) === grant.amount
    && effect.effect.wallet.id === grant.definitionId && effect.effect.wallet.revision === grant.definitionRevision, "issued_effect_chain");
  check(records.buckets.some((bucket) => bucket.grantId === grant.grantId), "grant_bucket_missing");
}

function assertCreditedStage({ receipt, reward, payment, grants, records, sourceRequests }: {
  receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow; payment: TrustedPaymentSnapshot; grants: readonly ReferralSandboxRow[];
  records: ReferralSandboxRecords; sourceRequests: readonly ReferralSandboxRow[];
}) {
  check(payment.refundedMinor === 0 && receipt.cumulativeRevokeQuantity === 0 && receipt.reversalStatus === "none", "credited_refund_state");
  check(grants.every((grant) => grant.revokedAt === null && one(records.buckets.filter((bucket) => bucket.grantId === grant.grantId)).reversed === 0), "credited_already_reversed");
  check(!sourceRequests.some((row) => row.requestKey === JSON.stringify(["promotion", reward.rewardId, "reversal-state"])), "credited_reversal_state");
}

function assertRefundStage({ evidence, stage, receipt, reward, payment, grants, sourceRequests, prior }: {
  evidence: ReferralSandboxEvidence; stage: "partial_refund" | "full_refund"; receipt: ReferralPaymentReceipt;
  reward: ReferralSandboxRow; payment: TrustedPaymentSnapshot; grants: readonly ReferralSandboxRow[];
  sourceRequests: readonly ReferralSandboxRow[];
  prior?: ReferralSandboxEvidence;
}) {
  const refunded = integer(payment.eligibleRefundedMinor);
  check(stage === "full_refund" ? refunded === payment.eligibleCashMinor : refunded > 0 && refunded < integer(payment.eligibleCashMinor), "refund_stage_amount");
  check(receipt.reversalStatus === "succeeded" && receipt.cumulativeRevokeQuantity > 0, "reversal_not_succeeded");
  const state = one(sourceRequests.filter((row) => row.requestKey === JSON.stringify(["promotion", reward.rewardId, "reversal-state"])));
  const result = json<ReverseFromSourceResult>(state.parameters);
  assertPurchaseRefund({ evidence, stage });
  if (stage === "full_refund") {
    check(prior, "full_refund_prior_missing");
    assertFullCancellation({ evidence, receipt, reward, grants, sourceRequests, historical: result, prior });
    return;
  }
  assertReversal({ result, receipt, grants, records: evidence.records });
  assertReversalReceipts({ evidence, receipt, reward, result });
}

function assertFullCancellation({ evidence: { scope, records }, receipt, reward, grants, sourceRequests, historical, prior }: {
  evidence: ReferralSandboxEvidence; receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow;
  grants: readonly ReferralSandboxRow[]; sourceRequests: readonly ReferralSandboxRow[];
  historical: ReverseFromSourceResult; prior: ReferralSandboxEvidence;
}) {
  check(receipt.cumulativeRevokeQuantity === receipt.originalAward!.originalQuantity && reward.canceledAt !== null
    && Number.isSafeInteger(reward.canceledAt) && reward.lastError === null, "full_reward_cancellation");
  const previous = one(prior.records.requests.filter((row) => row.requestKey === JSON.stringify(["promotion", reward.rewardId, "reversal-state"])));
  equal({ actual: historical, expected: json(previous.parameters), label: "historical_partial_reversal_changed" });
  check(historical.cumulativeQuantity > 0 && historical.cumulativeQuantity < receipt.cumulativeRevokeQuantity
    && historical.originalQuantity === receipt.originalAward!.originalQuantity && historical.requiresReview === false
    && historical.unrecovered === 0 && historical.held === 0 && historical.consumed === 0, "historical_partial_reversal");
  assertHistoricalPartialReceipt({ evidence: { scope, records }, prior, historical, reward });
  const marker = one(sourceRequests.filter((row) => row.requestKey === promotionSourceRequestKey({ rewardId: text(reward.rewardId), phase: "revoke" })));
  equal({ actual: json(marker.parameters), expected: { source: { kind: "promotion", rewardId: reward.rewardId },
    target: { workspaceId: scope.referrerWorkspaceId } }, label: "full_revoke_source" });
  for (const grant of grants) {
    assertCanceledGrant({ evidence: { scope, records }, reward, grant, historical });
  }
}

function assertCanceledGrant({ evidence: { scope, records }, reward, grant, historical }: {
  evidence: ReferralSandboxEvidence; reward: ReferralSandboxRow; grant: ReferralSandboxRow; historical: ReverseFromSourceResult;
}) {
  const bucket = one(records.buckets.filter((row) => row.grantId === grant.grantId));
  check(grant.revokedAt !== null && Number.isSafeInteger(grant.revokedAt) && bucket.revoked === 1
    && bucket.reversed === grant.amount && bucket.available === 0 && bucket.held === 0 && bucket.consumed === 0 && bucket.expired === 0, "full_source_bucket");
  const earlier = one(historical.effects.filter((effect) => effect.grantId === grant.grantId));
  const remaining = integer(grant.amount) - earlier.reversed;
  const revoked = one(records.receipts.filter((row) => row.requestKey === "promotion:revoke:" + text(grant.grantId)));
  const command = json<{ method: string; input: { grantId: string; target: { workspaceId: string }; correlationId: string } }>(revoked.command);
  const outcome = json<{ ok: boolean; value: { grantId: string; reversed: number; held: number; consumed: number } }>(revoked.result);
  check(revoked.guard === 1 && revoked.workspaceId === scope.referrerWorkspaceId && command.method === "revokeGrant"
    && command.input.grantId === grant.grantId && command.input.target.workspaceId === scope.referrerWorkspaceId
    && command.input.correlationId === reward.rewardId && outcome.ok === true && outcome.value.grantId === grant.grantId
    && outcome.value.reversed === remaining && outcome.value.held === 0 && outcome.value.consumed === 0, "full_revoke_receipt");
}

function assertHistoricalPartialReceipt({ evidence: { scope, records }, prior, historical, reward }: {
  evidence: ReferralSandboxEvidence; prior: ReferralSandboxEvidence; historical: ReverseFromSourceResult; reward: ReferralSandboxRow;
}) {
  const matches = records.receipts.filter((row) => {
    const command = json<{ method: string; input: { source?: { kind: string; rewardId: string }; target?: { workspaceId: string };
      cumulativeQuantity?: number; originalQuantity?: number; evidenceId?: string } }>(row.command);
    const outcome = json<{ ok: boolean; value: unknown }>(row.result);
    return command.method === "reverseFromSource" && command.input.source?.kind === "promotion"
      && command.input.source.rewardId === reward.rewardId && command.input.target?.workspaceId === scope.referrerWorkspaceId
      && command.input.cumulativeQuantity === historical.cumulativeQuantity && command.input.originalQuantity === historical.originalQuantity
      && row.guard === 1 && row.workspaceId === scope.referrerWorkspaceId && outcome.ok === true
      && canonical(outcome.value) === canonical(historical) && records.snapshots.some((row) => {
        const snapshot = json<TrustedPaymentSnapshot>(row.snapshot);
        return snapshot.paymentId === scope.canonicalPaymentId && integer(snapshot.eligibleRefundedMinor) > 0
          && integer(snapshot.eligibleRefundedMinor) < integer(snapshot.eligibleCashMinor)
          && command.input.evidenceId === canonical([snapshot.paymentId, snapshot.eventId]);
      });
  });
  check(matches.length > 0, "historical_partial_receipt_missing");
  for (const row of matches) {
    equal({ actual: row, expected: one(prior.records.receipts.filter((old) => old.receiptId === row.receiptId)), label: "historical_partial_receipt_changed" });
  }
}

function assertPurchaseRefund({ evidence: { scope, records }, stage }: {
  evidence: ReferralSandboxEvidence; stage: "partial_refund" | "full_refund";
}) {
  const purchaseGrants = records.grants.filter((grant) => grant.sourceKind === "purchase" && grant.sourceId === scope.purchaseId);
  check(purchaseGrants.length > 0, "purchase_grants_missing");
  const purchaseRefundFacts = records.paymentFacts.filter((row) => row.status === "refunded");
  if (stage === "partial_refund") {
    check(purchaseRefundFacts.length > 0, "purchase_partial_refund_fact_missing");
    check(purchaseRefundFacts.every((row) => json<ReferralSandboxRow>(json<ReferralSandboxRow>(row.fact).reversal).requiresReview === true), "purchase_partial_refund_claimed");
    for (const grant of purchaseGrants) {
      check(grant.revokedAt === null, "purchase_partial_grant_revoked");
    }
  } else {
    check(purchaseRefundFacts.some((row) => json<ReferralSandboxRow>(json<ReferralSandboxRow>(row.fact).reversal).requiresReview === false), "purchase_full_refund_unproved");
    for (const grant of purchaseGrants) {
      check(grant.revokedAt !== null, "purchase_full_grant_open");
      const bucket = records.buckets.find((item) => item.grantId === grant.grantId);
      if (bucket) {
        check(bucket.available === 0, "purchase_full_credit_available");
      }
    }
  }
}

function assertReversalReceipts({ evidence: { scope, records }, receipt, reward, result }: {
  evidence: ReferralSandboxEvidence; receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow; result: ReverseFromSourceResult;
}) {
  const rewardId = text(reward.rewardId);
  const reversalReceipts = records.receipts.filter((row) => {
    const command = json<{ method: string; input: { source?: { rewardId: string } } }>(row.command);
    return command.method === "reverseFromSource" && command.input.source?.rewardId === rewardId;
  });
  check(reversalReceipts.length > 0, "reversal_receipt_missing");
  check(reversalReceipts.some((row) => {
    const command = json<{ input: { cumulativeQuantity: number; originalQuantity: number; target: { workspaceId: string }; evidenceId: string } }>(row.command);
    const outcome = json<{ ok: boolean; value: ReverseFromSourceResult }>(row.result);
    return row.guard === 1 && row.workspaceId === scope.referrerWorkspaceId && outcome.ok === true
      && command.input.cumulativeQuantity === receipt.cumulativeRevokeQuantity && command.input.originalQuantity === reward.quantity
      && command.input.target.workspaceId === scope.referrerWorkspaceId && receipt.decision.status === "eligible"
      && command.input.evidenceId === receipt.decision.award.evidenceId && canonical(outcome.value) === canonical(result);
  }), "reversal_receipt_result");
}

function assertReversal({ result, receipt, grants, records }: {
  result: ReverseFromSourceResult; receipt: ReferralPaymentReceipt; grants: readonly ReferralSandboxRow[]; records: ReferralSandboxRecords;
}) {
  check(result.originalQuantity === receipt.originalAward!.originalQuantity && result.cumulativeQuantity === receipt.cumulativeRevokeQuantity
    && result.requestedQuantity === result.cumulativeQuantity && result.requiresReview === false && result.code === undefined
    && result.unrecovered === 0 && result.held === 0 && result.consumed === 0, "absolute_reversal_state");
  check(result.effects.length === grants.length, "reversal_effect_count");
  unique({ rows: result.effects, key: (effect) => effect.grantId, label: "reversal_effect" });
  for (const effect of result.effects) {
    const grant = one(grants.filter((row) => row.grantId === effect.grantId));
    const bucket = one(records.buckets.filter((row) => row.grantId === grant.grantId));
    const perQuantity = integer(grant.amount) / result.originalQuantity;
    check(Number.isSafeInteger(perQuantity) && effect.desired === perQuantity * result.cumulativeQuantity
      && effect.reversed === bucket.reversed && effect.reversed === effect.desired
      && effect.held === bucket.held && effect.consumed === bucket.consumed && effect.unrecovered === 0
      && effect.effectId === grant.effectId && effect.definition.id === grant.definitionId
      && effect.definition.revision === grant.definitionRevision && effect.unit === grant.unit, "reversal_effect_conservation");
  }
  for (const component of ["reversed", "held", "consumed", "unrecovered"] as const) {
    check(result[component] === result.effects.reduce((sum, effect) => sum + integer(effect[component]), 0), `reversal_total:${component}`);
  }
}

/** @aiUsage Require stable prior identities, original grants and append-only ledger history. */
export function assertPrior({ evidence, prior, receipt, reward }: {
  evidence: ReferralSandboxEvidence; prior: ReferralSandboxEvidence; receipt: ReferralPaymentReceipt; reward: ReferralSandboxRow;
}) {
  equal({ actual: evidence.scope, expected: prior.scope, label: "prior_scope" });
  const old = selectedReceipt(prior);
  check(old.receipt.identity === receipt.identity && old.row.id === selectedReceipt(evidence).row.id
    && old.receipt.rewardId === receipt.rewardId && old.receipt.cumulativeRevokeQuantity <= receipt.cumulativeRevokeQuantity, "prior_receipt_identity");
  equal({ actual: receipt.originalAward, expected: old.receipt.originalAward, label: "prior_original_award" });
  for (const key of ["registrations", "enrollments", "revisions", "pins", "claims"] as const) {
    equal({ actual: evidence.records[key], expected: prior.records[key], label: `prior_${key}` });
  }
  const originalGrants = prior.records.grants.filter((row) => row.sourceId === reward.rewardId);
  for (const grant of originalGrants) {
    const current = one(evidence.records.grants.filter((row) => row.grantId === grant.grantId));
    for (const field of ["sourceRecordId", "sourceId", "sourceKind", "sourceKey", "workspaceId", "scopeKey", "amount", "effectId", "packageId", "packageRevision", "startsAt", "expiresAt"] as const) {
      equal({ actual: current[field], expected: grant[field], label: `prior_grant:${field}` });
    }
  }
  const ownedGrantIds = new Set(evidence.records.grants.filter((row) => row.sourceId === reward.rewardId).map((row) => row.grantId));
  for (const bucket of prior.records.buckets) {
    const current = one(evidence.records.buckets.filter((row) => row.bucketId === bucket.bucketId));
    if (!ownedGrantIds.has(bucket.grantId)) {
      // Purchase buckets can reverse on a proved full refund; other controls must stay byte-for-byte stable.
      const grant = one(evidence.records.grants.filter((row) => row.grantId === bucket.grantId));
      if (grant.sourceKind !== "purchase" || grant.sourceId !== evidence.scope.purchaseId) {
        equal({ actual: current, expected: bucket, label: "control_bucket_changed" });
      }
    }
  }
  for (const entry of prior.records.ledger) {
    equal({ actual: one(evidence.records.ledger.filter((row) => row.entryId === entry.entryId)), expected: entry, label: "prior_ledger_changed" });
  }
  const sameReversal = old.receipt.cumulativeRevokeQuantity === receipt.cumulativeRevokeQuantity;
  if (sameReversal && originalGrants.length > 0) {
    const buckets = evidence.records.buckets.filter((row) => ownedGrantIds.has(row.grantId));
    const bucketIds = new Set(buckets.map((row) => row.bucketId));
    equal({ actual: buckets, expected: prior.records.buckets.filter((row) => ownedGrantIds.has(row.grantId)), label: "duplicate_bucket_changed" });
    equal({ actual: evidence.records.ledger.filter((row) => bucketIds.has(row.bucketId)), expected: prior.records.ledger.filter((row) => bucketIds.has(row.bucketId)), label: "duplicate_ledger_changed" });
  }
}
