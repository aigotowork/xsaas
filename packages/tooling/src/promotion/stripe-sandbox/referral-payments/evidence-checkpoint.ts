/** @aiPurpose Prove scoped referral identity, frozen payment decisions and bucket conservation from native rows. */
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralPaymentEnrollment, ReferralPaymentEvidence, ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { referralPaymentIdentity, selectReferralPayment, toReferralEvidence as projectReferralEvidence } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import { mergePaymentSnapshots } from "@xsaas/saas-server/modules/billing/commerce/facts/summary.ts";
import type { ReferralSandboxEvidence, ReferralSandboxScope, ReferralSandboxRow, ReferralSandboxRecords, ReferralSandboxStage } from "./evidence";
import { validateScope, provider, target, one, unique, json, text, signedInteger, integer, equal, check, selectedReceipt } from "./evidence-values";
import { assertStage, assertPrior } from "./evidence-stages";

const COMPONENTS = ["available", "held", "consumed", "expired", "reversed"] as const;
const RECORD_KEYS = {
  users: ["id"], workspaces: ["id"], referralCodes: ["referralCodeId", "code"], registrations: ["registrationId", "userId"], enrollments: ["enrollmentId"],
  revisions: ["revisionId"], pins: ["id", "enrollmentId"], histories: ["id"], snapshots: ["id"],
  referralPayments: ["id", "identity"], purchases: ["id"], paymentFacts: ["id"], claims: ["claimId", "admissionKey"],
  rewards: ["rewardId"], sources: ["sourceRecordId"], fulfillments: ["id", "effectKey"], grants: ["grantId"],
  buckets: ["bucketId", "grantId"], ledger: ["entryId"], events: ["eventId", "sequence"], requests: ["id"], receipts: ["receiptId"],
} as const;

/** @aiPurpose Prove native identity, award chronology and every original bucket component. @aiUsage Supply prior for every replay/refund checkpoint to prove stable identities, controls and no duplicate deductions; throws on unsupported evidence. */
export function assertReferralSandboxCheckpoint({ evidence, stage, prior }: {
  evidence: ReferralSandboxEvidence; stage: ReferralSandboxStage; prior?: ReferralSandboxEvidence;
}): void {
  validateScope(evidence.scope);
  check(["waiting", "credited", "partial_refund", "full_refund"].includes(stage), "unsupported_stage");
  check(stage === "waiting" ? !prior || prior.scope.runId === evidence.scope.runId : Boolean(prior), "prior_checkpoint_required");
  for (const [key, fields] of Object.entries(RECORD_KEYS)) {
    const rows = evidence.records[key as keyof ReferralSandboxRecords];
    check(Array.isArray(rows), `missing_collection:${key}`);
    for (const field of fields) {
      unique({ rows, key: (row) => canonical(row[field]), label: `${key}:${field}` });
    }
  }
  const enrollment = assertEnrollment(evidence);
  const { payment, payments } = assertPayments(evidence);
  const { row, receipt } = selectedReceipt(evidence);
  check(receipt.enrollment.enrollmentId === enrollment.enrollmentId, "receipt_enrollment");
  equal({ actual: receipt.enrollment, expected: enrollment, label: "frozen_enrollment" });
  const previous = evidence.records.referralPayments.map((item) => json<ReferralPaymentReceipt>(item.receipt));
  const decision = selectReferralPayment({ enrollment, canonicalPaymentId: evidence.scope.canonicalPaymentId,
    history: { complete: true, payments: payments.map(toReferralEvidence) }, previous, now: integer(receipt.updatedAt) });
  equal({ actual: receipt.decision, expected: decision, label: "native_payment_decision" });
  check(decision.status === "waiting" || decision.status === "eligible", "payment_not_awarded");
  const award = decision.award;
  check(award.originalQuantity > 0 && receipt.originalAward !== null, "original_award_missing");
  const original = receipt.originalAward;
  for (const field of ["identity", "canonicalPaymentId", "ordinal", "originalEligibleMinor", "originalQuantity", "terms", "availableAt"] as const) {
    equal({ actual: original[field], expected: award[field], label: `original_award:${field}` });
  }
  check(receipt.identity === referralPaymentIdentity({ enrollment, canonicalPaymentId: payment.paymentId }), "receipt_identity");
  check(row.version === receipt.version && integer(row.version) >= 1, "receipt_version");
  check(row.createdAt === receipt.createdAt && row.updatedAt === receipt.updatedAt, "receipt_times");
  check(receipt.admissionAttempted === true && receipt.admissionFailure === null && receipt.rewardId, "admission_incomplete");
  check(receipt.cumulativeRevokeQuantity === award.revokeQuantity, "revoke_quantity");
  const claim = one(evidence.records.claims.filter((item) => item.sourceId === payment.paymentId));
  const reward = one(evidence.records.rewards.filter((item) => item.claimId === claim.claimId));
  assertClaimReward({ evidence, row, receipt, claim, reward });
  assertLedger(evidence);
  assertStage({ evidence, stage, receipt, reward, payment, prior });
  if (prior) {
    assertPrior({ evidence, prior, receipt, reward });
  } else {
    check(stage === "waiting" || stage === "credited", "refund_prior_required");
  }
}

function toReferralEvidence(payment: TrustedPaymentSnapshot): ReferralPaymentEvidence {
  // Keep the Sandbox refund amount presence and safe-integer proof before the shared policy projection.
  if (!payment.disputed) {
    integer(payment.refundedMinor);
  }
  return projectReferralEvidence(payment);
}

function assertEnrollment({ scope, records }: ReferralSandboxEvidence): ReferralPaymentEnrollment {
  one(records.users.filter((row) => row.id === scope.buyerUserId && row.emailVerified === 1 && row.bannedAt === null));
  one(records.users.filter((row) => row.id === scope.referrerUserId && row.emailVerified === 1 && row.bannedAt === null));
  const registration = one(records.registrations);
  const enrollment = one(records.enrollments);
  const revision = one(records.revisions);
  const pin = one(records.pins);
  const expectedScope = { provider: "stripe", accountId: scope.accountId, mode: scope.mode };
  assertRegistration({ scope, records, registration, enrollment });
  check(enrollment.enrollmentId === scope.enrollmentId && enrollment.userId === scope.buyerUserId
    && enrollment.campaignId === scope.campaignId && enrollment.campaignRevision === scope.campaignRevision
    && enrollment.ruleKey === scope.ruleKey && enrollment.sourceKind === "payment"
    && enrollment.targetUserId === scope.referrerUserId && enrollment.workspaceId === scope.referrerWorkspaceId
    && enrollment.rejectionCode === null, "enrollment_identity");
  check(pin.enrollmentId === scope.enrollmentId, "pin_enrollment");
  equal({ actual: json(pin.providerScope), expected: expectedScope, label: "provider_pin" });
  check(revision.campaignId === scope.campaignId && revision.revision === scope.campaignRevision, "revision_identity");
  const terms = json<CampaignTerms>(revision.terms);
  const rule = one(terms.rules.filter((item) => item.key === scope.ruleKey));
  check(rule.kind === "referral_payment" && rule.referralPayment, "frozen_rule_missing");
  const offers = json<{ campaignId: string; campaignRevision: number; ruleKey: string; terms: CampaignTerms }[]>(registration.offersJson);
  const offer = one(offers.filter((item) => item.campaignId === scope.campaignId && item.ruleKey === scope.ruleKey));
  check(offer.campaignRevision === scope.campaignRevision, "registration_revision");
  equal({ actual: offer.terms, expected: terms, label: "registration_frozen_terms" });
  check(integer(enrollment.startsAt) >= integer(registration.verifiedAt)
    && integer(enrollment.paymentsUntil) === integer(enrollment.startsAt) + rule.referralPayment.paymentWindowSeconds * 1000, "enrollment_window");
  return { enrollmentId: scope.enrollmentId, campaignId: scope.campaignId, campaignRevision: scope.campaignRevision,
    ruleKey: scope.ruleKey, buyerUserId: scope.buyerUserId, buyerWorkspaceId: scope.buyerWorkspaceId,
    registeredAt: integer(registration.registeredAt), target: { userId: scope.referrerUserId, workspaceId: scope.referrerWorkspaceId },
    startsAt: integer(enrollment.startsAt), paymentsUntil: integer(enrollment.paymentsUntil), providerScope: { provider: "stripe", accountId: scope.accountId, mode: "test" },
    rule: rule.referralPayment };
}

function assertRegistration({ scope, records, registration, enrollment }: {
  scope: ReferralSandboxEvidence["scope"]; records: ReferralSandboxEvidence["records"]; registration: ReferralSandboxRow; enrollment: ReferralSandboxRow;
}) {
  for (const [id, owner] of [[scope.buyerWorkspaceId, scope.buyerUserId], [scope.referrerWorkspaceId, scope.referrerUserId]]) {
    check(one(records.workspaces.filter((row) => row.id === id)).personalOwnerId === owner, "personal_workspace_owner");
  }
  check(registration.userId === scope.buyerUserId && registration.personalWorkspaceId === scope.buyerWorkspaceId
    && registration.referrerUserId === scope.referrerUserId && registration.referrerWorkspaceId === scope.referrerWorkspaceId
    && text(registration.referralCode).length > 0, "registration_attribution");
  check(integer(registration.registeredAt) <= integer(registration.verifiedAt)
    && integer(registration.processedAt) >= integer(registration.verifiedAt), "registration_incomplete");
  check(enrollment.sourceId === registration.registrationId && registration.referralCode !== null, "registration_source_chain");
  const referralCode = one(records.referralCodes);
  check(referralCode.code === registration.referralCode && referralCode.userId === scope.referrerUserId
    && referralCode.workspaceId === scope.referrerWorkspaceId, "referral_code_owner");
}

function assertPayments({ scope, records }: ReferralSandboxEvidence) {
  const purchase = one(records.purchases);
  check(purchase.id === scope.purchaseId && purchase.actorId === scope.buyerUserId, "purchase_identity");
  provider({ row: purchase, scope });
  target({ row: purchase, workspaceId: scope.buyerWorkspaceId });
  const binding = json<ReferralSandboxRow>(purchase.bindingSnapshot);
  const productRef = json<{ id: string; revision: number }>(binding.productRef);
  check(binding.provider === "stripe" && binding.accountId === scope.accountId && binding.mode === scope.mode
    && text(binding.productId).startsWith("prod_") && text(binding.priceId).startsWith("price_") && productRef.id === purchase.productId
    && productRef.revision === purchase.productRevision, "purchase_binding");
  const history = one(records.histories);
  provider({ row: history, scope });
  check(history.buyerId === scope.buyerUserId && history.stage === "complete" && history.cursor === null
    && history.reviewReason === null, "history_incomplete");
  const customers = json<string[]>(history.customerIds);
  check(customers.length > 0 && new Set(customers).size === customers.length
    && integer(history.customerIndex) === customers.length, "history_customers_incomplete");
  const payments = readCompletePayments({ scope, records, history, customers });
  const paidPayments = payments.filter((item) => item.state === "paid");
  const payment = one(paidPayments.filter((item) => item.paymentId === scope.canonicalPaymentId));
  check(canonical(payment.productRefs) === canonical([{ id: purchase.productId, revision: purchase.productRevision }]), "purchase_product_chain");
  assertOriginalPayment({ scope, records, purchase, payment });
  assertPaymentFacts({ scope, records, purchase, payment });
  assertRefundFacts({ records, payment });
  return { payment, payments: paidPayments };
}

function readCompletePayments({ scope, records, history, customers }: {
  scope: ReferralSandboxScope; records: ReferralSandboxRecords; history: ReferralSandboxRow; customers: readonly string[];
}): TrustedPaymentSnapshot[] {
  const grouped = new Map<string, TrustedPaymentSnapshot[]>();
  unique({ rows: records.snapshots, key: (row) => canonical([row.provider, row.accountId, row.providerMode, row.paymentId, row.eventId]), label: "snapshot_event" });
  for (const row of records.snapshots) {
    provider({ row, scope });
    const snapshot = json<TrustedPaymentSnapshot>(row.snapshot);
    check(row.buyerId === scope.buyerUserId && snapshot.buyerId === scope.buyerUserId
      && row.workspaceId === scope.buyerWorkspaceId && snapshot.target.workspaceId === scope.buyerWorkspaceId
      && !snapshot.target.resource, "payment_buyer_scope");
    check(snapshot.provider === "stripe" && snapshot.accountId === scope.accountId && snapshot.mode === scope.mode
      && snapshot.paymentId === row.paymentId && snapshot.eventId === row.eventId
      && snapshot.observedAt === row.observedAt && snapshot.eventCreatedAt === row.eventCreatedAt, "snapshot_columns");
    check(customers.includes(snapshot.customerId), "history_customer_missing");
    const entries = grouped.get(snapshot.paymentId) ?? [];
    entries.push(snapshot);
    grouped.set(snapshot.paymentId, entries);
  }
  return [...grouped.values()].map((snapshots) => {
    const payment = mergePaymentSnapshots({ snapshots, complete: true });
    check(payment !== null && payment.completeness === "complete" && payment.reviewReasons.length === 0, "payment_incomplete");
    if (payment.state === "paid") {
      check(integer(history.completeThrough) >= integer(payment.paidAt), "history_fence");
      check(integer(payment.eligibleCashMinor) >= integer(payment.eligibleRefundedMinor)
        && integer(payment.cashPaidMinor) >= integer(payment.refundedMinor), "payment_amounts");
    }
    return payment;
  });
}

function assertOriginalPayment({ scope, records, purchase, payment }: {
  scope: ReferralSandboxScope; records: ReferralSandboxRecords; purchase: ReferralSandboxRow; payment: TrustedPaymentSnapshot;
}) {
  check(payment.source === "native_checkout" && payment.purchaseId === scope.purchaseId && payment.state === "paid"
    && payment.checkoutSessionId === purchase.checkoutSessionId && payment.customerId === purchase.customerId, "native_payment_chain");
  const [original] = records.snapshots.filter((row) => row.paymentId === scope.canonicalPaymentId && row.eventId === scope.originalEventId);
  check(original && json<TrustedPaymentSnapshot>(original.snapshot).state === "paid", "original_event_missing");
  const identity = json<unknown[]>(scope.canonicalPaymentId);
  const providerId = identity[3] === "invoice" ? payment.invoiceId : identity[3] === "payment_intent" ? payment.paymentIntentIds[0] : payment.checkoutSessionId;
  check(identity[4] === providerId, "canonical_payment_object");
}

function assertPaymentFacts({ scope, records, purchase, payment }: {
  scope: ReferralSandboxScope; records: ReferralSandboxRecords; purchase: ReferralSandboxRow; payment: TrustedPaymentSnapshot;
}) {
  const binding = json<ReferralSandboxRow>(purchase.bindingSnapshot);
  unique({ rows: records.paymentFacts, key: (row) => canonical([row.provider, row.accountId, row.providerMode, row.eventId, row.objectId]), label: "fact_event" });
  for (const row of records.paymentFacts) {
    provider({ row, scope });
    const fact = json<ReferralSandboxRow>(row.fact);
    check(row.purchaseId === scope.purchaseId && fact.eventId === row.eventId && fact.objectId === row.objectId
      && fact.status === row.status && fact.coverageKey === row.coverageKey && fact.accountId === scope.accountId
      && fact.provider === "stripe" && fact.mode === scope.mode && fact.customerId === purchase.customerId
      && fact.productId === binding.productId && fact.priceId === binding.priceId && fact.quantity === purchase.quantity, "payment_fact_identity");
    check(row.processedAt !== null && Number.isSafeInteger(row.processedAt), "payment_fact_unprocessed");
  }
  const paid = records.paymentFacts.filter((row) => row.eventId === scope.originalEventId && row.status === "paid");
  check(paid.length > 0, "original_paid_fact_missing");
  check(paid.every((row) => {
    const fact = json<ReferralSandboxRow>(row.fact);
    return fact.checkoutSessionId === purchase.checkoutSessionId
      && (fact.invoiceId === null || fact.invoiceId === undefined || fact.invoiceId === payment.invoiceId)
      && (fact.paymentIntentId === undefined || fact.paymentIntentId === payment.paymentIntentIds[0]);
  }), "original_payment_fact_chain");
}

function assertRefundFacts({ records, payment }: { records: ReferralSandboxRecords; payment: TrustedPaymentSnapshot }) {
  const refunds = payment.refunds.filter((item) => item.status === "succeeded");
  unique({ rows: refunds, key: (item) => item.refundId, label: "refund_identity" });
  check(refunds.every((item) => payment.chargeIds.includes(item.chargeId)), "refund_charge_chain");
  check(refunds.reduce((sum, item) => sum + integer(item.amountMinor), 0) === payment.refundedMinor, "refund_facts_incomplete");
  if (integer(payment.refundedMinor) > 0) {
    check(records.paymentFacts.some((row) => {
      if (row.status !== "refunded") {
        return false;
      }
      const fact = json<ReferralSandboxRow>(row.fact);
      const reversal = json<ReferralSandboxRow>(fact.reversal);
      return (fact.invoiceId === payment.invoiceId && payment.invoiceId !== null
        || payment.paymentIntentIds.includes(text(fact.paymentIntentId))) && reversal.amountMinor === payment.refundedMinor
        && reversal.totalMinor === payment.cashPaidMinor && reversal.requiresReview === (payment.refundedMinor !== payment.cashPaidMinor);
    }), "native_refund_fact_missing");
  }
}

function assertClaimReward({ evidence: { scope }, row, receipt, claim, reward }: {
  evidence: ReferralSandboxEvidence; row: ReferralSandboxRow; receipt: ReferralPaymentReceipt; claim: ReferralSandboxRow; reward: ReferralSandboxRow;
}) {
  const award = receipt.originalAward!;
  for (const item of [claim, reward]) {
    check(item.campaignId === scope.campaignId && item.campaignRevision === scope.campaignRevision && item.ruleKey === scope.ruleKey
      && item.targetUserId === scope.referrerUserId && item.workspaceId === scope.referrerWorkspaceId
      && item.sourceKind === "payment" && item.sourceId === scope.canonicalPaymentId && item.budgetUnits === award.terms.budgetUnits, "claim_reward_chain");
  }
  check(claim.actorUserId === scope.buyerUserId && claim.periodKey === "payment"
    && claim.requestKey === `referral-payment:${text(row.id)}`, "claim_request_chain");
  check(reward.rewardId === receipt.rewardId && reward.claimId === claim.claimId && reward.occurrence === 0
    && reward.quantity === award.originalQuantity && reward.startsAt === award.availableAt
    && reward.packageId === award.terms.packageRef.id && reward.packageRevision === award.terms.packageRef.revision, "reward_original_terms");
}

function assertLedger({ scope, records }: ReferralSandboxEvidence) {
  for (const row of [...records.sources, ...records.fulfillments, ...records.grants, ...records.buckets, ...records.ledger, ...records.events]) {
    check(row.workspaceId === scope.buyerWorkspaceId || row.workspaceId === scope.referrerWorkspaceId, "financial_workspace");
  }
  unique({ rows: records.sources, key: (row) => canonical([row.scopeKey, row.sourceKey]), label: "source_effect" });
  unique({ rows: records.grants, key: (row) => canonical([row.sourceRecordId, row.packageId, row.packageRevision, row.effectId]), label: "grant_effect" });
  unique({ rows: records.ledger, key: (row) => canonical([row.bucketId, row.eventId]), label: "ledger_bucket_event" });
  for (const grant of records.grants) {
    assertGrantSource({ grant, sources: records.sources, scope });
  }
  for (const bucket of records.buckets) {
    const grant = one(records.grants.filter((row) => row.grantId === bucket.grantId));
    assertBucketLedger({ bucket, grant, entries: records.ledger.filter((row) => row.bucketId === bucket.bucketId) });
  }
  for (const entry of records.ledger) {
    const bucket = one(records.buckets.filter((row) => row.bucketId === entry.bucketId));
    const grant = one(records.grants.filter((row) => row.grantId === bucket.grantId));
    const event = one(records.events.filter((row) => row.eventId === entry.eventId));
    assertLedgerEvent({ entry, bucket, grant, event });
  }
}

function assertGrantSource({ grant, sources, scope }: {
  grant: ReferralSandboxRow; sources: readonly ReferralSandboxRow[]; scope: ReferralSandboxScope;
}) {
  const source = one(sources.filter((row) => row.sourceRecordId === grant.sourceRecordId));
  for (const field of ["workspaceId", "scopeKey", "sourceKey", "sourceKind", "sourceId"] as const) {
    check(source[field] === grant[field], `grant_source:${field}`);
  }
  check(integer(grant.amount) > 0, "grant_amount");
  if (grant.sourceId === scope.purchaseId) {
    check(grant.sourceKind === "purchase" && grant.workspaceId === scope.buyerWorkspaceId
      && source.sourceKind === "purchase" && source.workspaceId === scope.buyerWorkspaceId, "purchase_source_distinction");
  }
}

function assertBucketLedger({ bucket, grant, entries }: {
  bucket: ReferralSandboxRow; grant: ReferralSandboxRow; entries: readonly ReferralSandboxRow[];
}) {
  for (const field of ["workspaceId", "scopeKey", "resourceKind", "resourceId", "kind", "definitionId", "definitionRevision", "unit", "startsAt", "expiresAt", "periodStart", "periodEnd"] as const) {
    check(bucket[field] === grant[field], `bucket_grant:${field}`);
  }
  check(entries.length > 0, "bucket_ledger_missing");
  let total = 0;
  for (const component of COMPONENTS) {
    const value = integer(bucket[component]);
    const sum = entries.reduce((amount, entry) => amount + signedInteger(entry[`${component}Delta`]), 0);
    check(Number.isSafeInteger(sum) && sum === value, `ledger_component:${component}`);
    total += value;
  }
  check(Number.isSafeInteger(total) && total === grant.amount, "bucket_conservation");
}

function assertLedgerEvent({ entry, bucket, grant, event }: {
  entry: ReferralSandboxRow; bucket: ReferralSandboxRow; grant: ReferralSandboxRow; event: ReferralSandboxRow;
}) {
  check(entry.workspaceId === bucket.workspaceId && entry.scopeKey === bucket.scopeKey
    && event.workspaceId === entry.workspaceId && event.scopeKey === entry.scopeKey, "ledger_event_scope");
  check(event.grantId === null || event.grantId === bucket.grantId, "ledger_event_grant");
  check(event.sourceId === null || event.sourceId === grant.sourceId, "ledger_event_source");
  check(event.sourceKey === null || event.sourceKey === grant.sourceKey, "ledger_event_source_key");
  const change = json<ReferralSandboxRow>(event.change);
  if (change.kind === "grant") {
    assertGrantLedgerEvent({ change, entry });
  }
  if (change.kind === "balance" && change.action === "reversed") {
    const reversedDelta = signedInteger(entry.reversedDelta);
    const expiredDelta = signedInteger(entry.expiredDelta);
    check(change.amount === reversedDelta && reversedDelta >= 0 && expiredDelta >= 0
      && entry.availableDelta === -reversedDelta - expiredDelta && entry.heldDelta === 0 && entry.consumedDelta === 0, "reversal_ledger_event");
  }
}

function assertGrantLedgerEvent({ change, entry }: { change: ReferralSandboxRow; entry: ReferralSandboxRow }) {
  const issued = change.action === "issued" && change.amount === entry.availableDelta && entry.reversedDelta === 0;
  const revoked = change.action === "revoked" && change.amount === entry.reversedDelta && entry.availableDelta === -integer(change.amount);
  check((issued || revoked) && entry.heldDelta === 0 && entry.consumedDelta === 0 && entry.expiredDelta === 0, "grant_ledger_event");
}
