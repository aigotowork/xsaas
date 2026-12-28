/** @aiPurpose Accept native receipt pinning, read-only D1 progress and global selection without provider or funding work. */

import { env } from "cloudflare:workers";
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { describe, expect, test } from "vitest";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { teamTable } from "@xsaas/app/db/schema.ts";
import { commercePaymentHistoryTable, promotionCampaignTable, promotionCampaignRevisionTable, promotionEnrollmentTable, promotionReferralPaymentTable, promotionReferralPaymentScopeTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { persistPaymentSnapshot, type TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { referralPaymentIdentity } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import { createPromotionReferralPaymentRepo, createReferralRecoveryCandidateQuery } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationReferralPaymentRecovery } from "@xsaas/saas-server/composition/promotion/maintenance.ts";
import type { ReferralPaymentAward, ReferralPaymentEnrollment, ReferralPaymentReceipt, ReferralPaymentRecoveryScope } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";

const NOW = 1793606286102;
const RAW_TABLES = ["user", "team", "promotion_enrollment", "promotion_referral_payment_scope", "commerce_payment_history",
  "commerce_payment_snapshot", "promotion_referral_payment", "promotion_referral_payment_recovery", "promotion_claim", "promotion_reward"];

describe("native referral recovery D1 observations", () => {
  test("initial review persists without pin and remains read-only across due and native postponement", async () => {
    const f = await fixture();
    expect(await f.store.getProviderScope({ enrollmentId: f.scope.enrollmentId })).toBeNull();
    const due = await f.db.select({ recoverAt: promotionReferralPaymentTable.recoverAt }).from(promotionReferralPaymentTable)
      .where(eq(promotionReferralPaymentTable.identity, f.receipt.identity)).get();
    expect(due?.recoverAt).toBeTypeOf("number");
    const recoverAt = due!.recoverAt!;
    let before = await rawTables();
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => recoverAt - 1 }).readProgress({ scope: f.scope, now: recoverAt - 1 }))
      .toMatchObject({ action: "not_due", selected: false, recoverAt, receipt: { decision: "review", version: 1 } });
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => recoverAt }).readProgress({ scope: f.scope, now: recoverAt }))
      .toMatchObject({ action: "ready", selected: true, recoverAt, lastOutcome: "unknown", receipt: { reviewCode: "incomplete_history" } });
    expect(await rawTables()).toEqual(before);
    await f.store.postpone({ identity: f.receipt.identity, now: recoverAt });
    const postponed = await f.db.select().from(promotionReferralPaymentTable)
      .where(eq(promotionReferralPaymentTable.identity, f.receipt.identity)).get();
    expect(postponed?.version).toBe(1);
    expect(postponed?.receipt).toEqual(f.receipt);
    expect(postponed!.recoverAt).toBeGreaterThan(recoverAt);
    before = await rawTables();
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => recoverAt }).readProgress({ scope: f.scope, now: recoverAt }))
      .toMatchObject({ action: "not_due", recoverAt: postponed!.recoverAt, receipt: { version: 1 } });
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => postponed!.recoverAt! }).readProgress({ scope: f.scope, now: postponed!.recoverAt! }))
      .toMatchObject({ action: "ready", selected: true });
    expect(await rawTables()).toEqual(before);
  });

  test("first award pins natively while missing or foreign pin and wrong target fail closed", async () => {
    const f = await fixture();
    const award: ReferralPaymentAward = { identity: f.receipt.identity, canonicalPaymentId: f.receipt.canonicalPaymentId,
      ordinal: 1, evidenceId: "reader-fixture", originalEligibleMinor: 1000, refundedEligibleMinor: 0,
      originalQuantity: 10, retainedQuantity: 10, revokeQuantity: 0, availableAt: NOW + 120000,
      terms: { packageRef: { id: "reader-package", revision: 1 }, quantity: 10, budgetUnits: 10, delaySeconds: 120 } };
    const awarded: ReferralPaymentReceipt = { ...f.receipt, originalAward: award, decision: { status: "waiting", award },
      version: 2, updatedAt: NOW + 1 };
    expect(await f.store.saveReceipt({ receipt: awarded, expectedVersion: 1 })).toBe(true);
    expect(await f.store.getProviderScope({ enrollmentId: f.scope.enrollmentId })).toEqual(f.receipt.enrollment.providerScope);
    let before = await rawTables();
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => award.availableAt - 1 }).readProgress({ scope: f.scope, now: award.availableAt - 1 }))
      .toMatchObject({ action: "not_due", receipt: { decision: "waiting", version: 2 } });
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => award.availableAt }).readProgress({ scope: f.scope, now: award.availableAt }))
      .toMatchObject({ action: "ready", selected: true });
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => award.availableAt }).readProgress({ scope: { ...f.scope, referrerWorkspaceId: f.scope.buyerWorkspaceId }, now: award.availableAt })).toMatchObject({ action: "unavailable", selected: false });
    expect(await rawTables()).toEqual(before);
    const pin = await f.db.select().from(promotionReferralPaymentScopeTable)
      .where(eq(promotionReferralPaymentScopeTable.enrollmentId, f.scope.enrollmentId)).get();
    // Deliberate corruption inputs exercise the observer; no successful financial effects are seeded.
    await f.db.delete(promotionReferralPaymentScopeTable).where(eq(promotionReferralPaymentScopeTable.enrollmentId, f.scope.enrollmentId));
    before = await rawTables();
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => award.availableAt }).readProgress({ scope: f.scope, now: award.availableAt }))
      .toMatchObject({ action: "unavailable", selected: false });
    expect(await rawTables()).toEqual(before);
    await f.db.insert(promotionReferralPaymentScopeTable).values({ enrollmentId: f.scope.enrollmentId, createdAt: pin!.createdAt,
      providerScope: { ...pin!.providerScope, accountId: "foreign-reader-account" } });
    before = await rawTables();
    expect(await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => award.availableAt }).readProgress({ scope: f.scope, now: award.availableAt }))
      .toMatchObject({ action: "unavailable", selected: false });
    expect(await rawTables()).toEqual(before);
  });

  test("scoped progress respects the native global five-buyer window", async () => {
    const fixtures = [];
    for (let index = 0; index < 6; index++) {
      fixtures.push(await fixture());
    }
    const due = await fixtures[0].db.select({ recoverAt: promotionReferralPaymentTable.recoverAt }).from(promotionReferralPaymentTable)
      .where(eq(promotionReferralPaymentTable.identity, fixtures[0].receipt.identity)).get();
    const query = createReferralRecoveryCandidateQuery({ now: due!.recoverAt! });
    const before = await rawTables();
    const candidates = await env.D1_DB.prepare(query.sql).bind(...query.params).all<{ buyerId: string }>();
    expect(candidates.results).toHaveLength(5);
    const outside = fixtures.find((f) => !candidates.results.some((row) => row.buyerId === f.scope.buyerUserId));
    expect(outside).toBeDefined();
    const progress = await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => due!.recoverAt! }).readProgress({ scope: outside!.scope, now: due!.recoverAt! });
    expect(progress).toMatchObject({ action: "ready", selected: false });
    for (const other of fixtures.filter((f) => f !== outside)) {
      expect(JSON.stringify(progress)).not.toContain(other.scope.buyerUserId);
    }
    expect(await rawTables()).toEqual(before);
  });
});

async function fixture() {
  const db = drizzle(env.D1_DB.withSession("first-primary"));
  const users = await db.insert(userTable).values([
    { email: `reader-buyer-${crypto.randomUUID()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(NOW) },
    { email: `reader-target-${crypto.randomUUID()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(NOW) },
  ]).returning();
  const spaces = await db.insert(teamTable).values(users.map((user) => ({ name: "Reader fixture", slug: crypto.randomUUID(), personalOwnerId: user.id }))).returning();
  const providerScope = { provider: "stripe", accountId: `reader-account-${crypto.randomUUID()}`, mode: "test" } as const;
  const canonicalPaymentId = JSON.stringify([providerScope.provider, providerScope.accountId, providerScope.mode, "payment_intent", crypto.randomUUID()]);
  const rule: ReferralPaymentEnrollment["rule"] = { firstPayments: 2, paymentWindowSeconds: 1000, waitingSeconds: 120,
    combinesWithDiscount: true, productRefs: [{ id: "reader-product", revision: 1 }], reward: { kind: "fixed_package",
      terms: { packageRef: { id: "reader-package", revision: 1 }, quantity: 10, budgetUnits: 10, delaySeconds: 120 } } };
  const terms: CampaignTerms = { name: "Reader fixture", startsAt: NOW - 10000, endsAt: NOW + 1000000,
    limits: { campaignClaims: 100, userClaims: 2, userPeriodClaims: 2, budgetUnits: 1000 }, rules: [{ key: "reader-rule", kind: "referral_payment",
      conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false, referralPayment: rule }] };
  const [campaign] = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms, draftVersion: 1,
    activeRevision: 1, createdAt: NOW - 10000, updatedAt: NOW - 10000 }).returning();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1, terms, publishedAt: NOW - 10000 });
  // Persisted enrollment/history inputs are reader fixtures, not proof of account admission or provider validation.
  const [enrolled] = await db.insert(promotionEnrollmentTable).values({ userId: users[0].id, campaignId: campaign.campaignId,
    campaignRevision: 1, ruleKey: "reader-rule", sourceKind: "payment", sourceId: canonicalPaymentId,
    targetUserId: users[1].id, workspaceId: spaces[1].id, startsAt: NOW - 10000, paymentsUntil: NOW + 1000000,
    claimId: null, rejectionCode: null, createdAt: NOW - 10000 }).returning();
  const enrollment: ReferralPaymentEnrollment = { enrollmentId: enrolled.enrollmentId, campaignId: campaign.campaignId,
    campaignRevision: 1, ruleKey: enrolled.ruleKey, buyerUserId: users[0].id, buyerWorkspaceId: spaces[0].id,
    target: { userId: users[1].id, workspaceId: spaces[1].id }, registeredAt: NOW - 20000, startsAt: enrolled.startsAt,
    paymentsUntil: enrolled.paymentsUntil!, providerScope, rule };
  const snapshot: TrustedPaymentSnapshot = { ...providerScope, paymentId: canonicalPaymentId, eventId: crypto.randomUUID(),
    eventCreatedAt: NOW - 5000, source: "native_checkout", purchaseId: crypto.randomUUID(), customerId: crypto.randomUUID(),
    subscriptionId: null, checkoutSessionId: crypto.randomUUID(), invoiceId: null, paymentIntentIds: [], chargeIds: [],
    buyerId: users[0].id, target: { workspaceId: spaces[0].id }, productRefs: rule.productRefs, state: "paid", paidAt: NOW - 5000,
    observedAt: NOW - 2000, currency: "usd", grossMinor: 1000, discountMinor: 0, taxMinor: 0, creditMinor: 0,
    totalMinor: 1000, cashPaidMinor: 1000, eligibleCashMinor: 1000, refundedMinor: 0, eligibleRefundedMinor: 0,
    refundAllocation: "none", discounts: [], discountAllowsReferral: true, lines: [], refunds: [], disputed: false,
    disputeIds: [], completeness: "complete", reviewReasons: [] };
  // Native persistence only: this synthetic trusted fact is not a webhook or financial-acceptance assertion.
  await persistPaymentSnapshot({ snapshot, runtime: createTestBillingRuntime({ database: env.D1_DB, now: NOW }) });
  await db.insert(commercePaymentHistoryTable).values({ provider: providerScope.provider, accountId: providerScope.accountId,
    providerMode: providerScope.mode, buyerId: users[0].id, customerIds: [snapshot.customerId], customerIndex: 0,
    scanId: crypto.randomUUID(), stage: "sessions", cursor: null, startedAt: NOW - 1102, completeThrough: null,
    reviewReason: null, updatedAt: NOW });
  const receipt: ReferralPaymentReceipt = { identity: referralPaymentIdentity({ enrollment, canonicalPaymentId }), enrollment,
    canonicalPaymentId, decision: { status: "review", code: "incomplete_history" }, originalAward: null,
    cumulativeRevokeQuantity: 0, admissionFailure: null, admissionAttempted: false, rewardId: null, reversalStatus: "none",
    createdAt: NOW, updatedAt: NOW, version: 1 };
  const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
  expect(await store.saveReceipt({ receipt, expectedVersion: null })).toBe(true);
  const scope: ReferralPaymentRecoveryScope = { ...providerScope, buyerUserId: enrollment.buyerUserId,
    buyerWorkspaceId: enrollment.buyerWorkspaceId, enrollmentId: enrollment.enrollmentId, campaignId: enrollment.campaignId,
    campaignRevision: enrollment.campaignRevision, ruleKey: enrollment.ruleKey, canonicalPaymentId,
    referrerUserId: enrollment.target.userId, referrerWorkspaceId: enrollment.target.workspaceId };
  return { db, store, scope, receipt };
}

async function rawTables() {
  const rows = await env.D1_DB.batch(RAW_TABLES.map((table) => env.D1_DB.prepare(`SELECT * FROM ${table} ORDER BY rowid`)));
  return rows.map((row) => row.results);
}
