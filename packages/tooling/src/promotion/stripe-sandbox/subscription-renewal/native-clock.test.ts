/** @aiPurpose Check original native renewal lineage using the shared synthetic fixture. */
import { expect, test, vi } from "vitest";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { assertSandboxNativeRenewal } from "./evidence";
import { nativeRenewalFixture as nativeFixture } from "./fixtures";

vi.mock("server-only", () => ({}));

test("retains two actual invoice coverages and ordinals but only one payment_once purchased grant", () => {
  const fixture = nativeFixture();
  assertSandboxNativeRenewal(fixture);
  const duplicate = structuredClone(fixture.evidence);
  for (const row of duplicate.records.referralPayments) {
    const receipt = row.receipt as ReferralPaymentReceipt;
    receipt.version += 1;
    receipt.updatedAt += 1;
  }
  assertSandboxNativeRenewal({ ...fixture, evidence: duplicate, prior: fixture.evidence });
  expect(duplicate.records.grants.filter((row) => row.sourceKind === "purchase")).toHaveLength(1);
});

test.each(["missing_first_session", "remote_binding", "coverage", "event", "history", "deadline", "ordinal", "ledger", "extra_purchase", "recovery_grant"])("rejects %s synthetic native inconsistency", (kind) => {
  const fixture = nativeFixture();
  const { records } = fixture.evidence;
  const prior = structuredClone(fixture.evidence);
  if (kind === "missing_first_session") {
    const snapshot = records.snapshots[0].snapshot as TrustedPaymentSnapshot;
    snapshot.checkoutSessionId = null;
  }
  if (kind === "remote_binding") {
    Object.assign(records.purchases[0], { productId: fixture.scope.productId });
  }
  if (kind === "coverage") {
    Object.assign(records.paymentFacts[1], { coverageStart: 0 });
  }
  if (kind === "event") {
    Object.assign(records.paymentFacts[1], { eventId: "evt_foreign" });
  }
  if (kind === "history") {
    Object.assign(records.histories[0], { completeThrough: 0 });
  }
  if (kind === "deadline") {
    const receipt = records.referralPayments[1].receipt as ReferralPaymentReceipt;
    receipt.enrollment.paymentsUntil = fixture.provider.invoice.status_transitions.paid_at! * 1000;
  }
  if (kind === "ordinal") {
    const receipt = records.referralPayments[1].receipt as ReferralPaymentReceipt;
    receipt.originalAward!.ordinal = 1;
  }
  if (kind === "ledger") {
    Object.assign(records.ledger[0], { availableDelta: 1 });
  }
  if (kind === "extra_purchase") {
    records.grants = [...records.grants, { ...records.grants[0], grantId: "extra" }];
  }
  if (kind === "recovery_grant") {
    Object.assign(records.grants[0], { sourceKey: "changed-effect" });
  }
  expect(() => assertSandboxNativeRenewal({ ...fixture, prior })).toThrow("sandbox_subscription_evidence:");
});


test("discounted first and full-price renewal retain adopted consent, two ordinals and the original once/ledger rows", () => {
  const fixture = nativeFixture({ discountedFirst: true });
  assertSandboxNativeRenewal(fixture);
  const snapshots = fixture.evidence.records.snapshots.map((row) => row.snapshot as TrustedPaymentSnapshot);
  expect(snapshots.map((payment) => [payment.grossMinor, payment.discountMinor, payment.cashPaidMinor, payment.eligibleCashMinor]))
    .toEqual([[500, 63, 437, 437], [500, 0, 500, 500]]);
  expect(snapshots[0].discounts).toEqual([{ discountId: "di_first", couponId: "coupon_first", promotionCodeId: "promo_first", amountMinor: 63 }]);
  expect(snapshots[0].discountAllowsReferral).toBe(true);
  const receipts = fixture.evidence.records.referralPayments.map((row) => row.receipt as ReferralPaymentReceipt);
  expect(receipts.map((receipt) => receipt.originalAward!.ordinal)).toEqual([1, 2]);
  const duplicate = structuredClone(fixture.evidence);
  assertSandboxNativeRenewal({ ...fixture, evidence: duplicate, prior: fixture.evidence });
  expect(duplicate.records.grants.filter((row) => row.sourceKind === "purchase")).toHaveLength(1);
  expect(duplicate.records.ledger).toEqual(fixture.evidence.records.ledger);
});

test.each(["discountId", "couponId", "promotionCodeId", "amountMinor"] as const)("native/provider %s conflict cannot hide behind equal totals", (field) => {
  const fixture = nativeFixture({ discountedFirst: true });
  const snapshot = fixture.evidence.records.snapshots[0].snapshot as TrustedPaymentSnapshot;
  const discount = snapshot.discounts[0];
  if (field === "amountMinor") {
    discount.amountMinor = 62;
  } else {
    discount[field] = "foreign";
  }
  expect(() => assertSandboxNativeRenewal(fixture)).toThrow("native_actual:discounts");
});

test("expanded provider identity alone does not confer native discount stacking consent", () => {
  const fixture = nativeFixture({ discountedFirst: true });
  const snapshot = fixture.evidence.records.snapshots[0].snapshot as TrustedPaymentSnapshot;
  snapshot.discountAllowsReferral = null;
  expect(() => assertSandboxNativeRenewal(fixture)).toThrow("native_rebate_ordinal");
});

test("a complete history projection retains original signed invoice evidence and unchanged financial rows", () => {
  const { fixture, financial, originalAward } = historyProjectedFixture();
  const { records } = fixture.evidence;
  expect(() => assertSandboxNativeRenewal(fixture)).not.toThrow();
  expect({ grants: records.grants, buckets: records.buckets, ledger: records.ledger }).toEqual(financial);
  expect((records.referralPayments[1].receipt as ReferralPaymentReceipt).originalAward).toEqual(originalAward);
});

test("a history projection requires the current reconciled decision while retaining the original award", () => {
  const { fixture, originalAward } = historyProjectedFixture();
  const receipt = fixture.evidence.records.referralPayments[1].receipt as ReferralPaymentReceipt;
  if (receipt.decision.status !== "eligible") {
    throw new Error("expected_eligible_fixture");
  }
  receipt.decision.award.evidenceId = originalAward!.evidenceId;
  expect(() => assertSandboxNativeRenewal(fixture)).toThrow("native_rebate_ordinal");
});

test.each(["missing", "review", "failed", "foreign_customer", "foreign_invoice"])("a complete history projection cannot replace %s original signed evidence", (kind) => {
  const { fixture } = historyProjectedFixture();
  const { records } = fixture.evidence;
  const original = records.snapshots[1].snapshot as TrustedPaymentSnapshot;
  if (kind === "missing") {
    records.snapshots = records.snapshots.filter((row) => (row.snapshot as TrustedPaymentSnapshot).eventId !== original.eventId);
  }
  if (kind === "review") {
    original.completeness = "review";
    original.reviewReasons = ["provider_pagination_incomplete"];
  }
  if (kind === "failed") {
    original.state = "failed";
  }
  if (kind === "foreign_customer") {
    original.customerId = "cus_foreign";
  }
  if (kind === "foreign_invoice") {
    original.invoiceId = "in_foreign";
  }
  expect(() => assertSandboxNativeRenewal(fixture)).toThrow("original_event_native_join");
});

function historyProjectedFixture() {
  const fixture = nativeFixture({ discountedFirst: true });
  const { records } = fixture.evidence;
  const financial = structuredClone({ grants: records.grants, buckets: records.buckets, ledger: records.ledger });
  const original = records.snapshots[1].snapshot as TrustedPaymentSnapshot;
  const history = { ...structuredClone(original), eventId: `history:scan:${original.invoiceId}`,
    eventCreatedAt: fixture.provider.clock.frozen_time * 1000, observedAt: fixture.provider.clock.frozen_time * 1000 };
  records.snapshots = [...records.snapshots, { paymentId: history.paymentId, snapshot: history }];
  const receipt = records.referralPayments[1].receipt as ReferralPaymentReceipt;
  const originalAward = structuredClone(receipt.originalAward);
  if (receipt.decision.status !== "eligible") {
    throw new Error("expected_eligible_fixture");
  }
  // Reconciliation refreshes the decision evidence; the committed original award stays frozen.
  receipt.decision = { ...receipt.decision, award: { ...receipt.decision.award,
    evidenceId: canonical([history.paymentId, history.eventId]) } };
  return { fixture, financial, originalAward };
}
