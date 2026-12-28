/// <reference types="@cloudflare/vitest-plugin/types" />
import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { drizzle } from "drizzle-orm/d1";
import { createD1DiscountResourcesRepo, createD1PromotionCampaignRepo, createD1PromotionAccountRepo, createD1OnboardingRepo, createD1PromotionReferralsRepo, createPromotionReferralPaymentRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationBillingRuntime } from "@xsaas/saas-server/composition/billing/index.ts";
import { createApplicationCommerceAnalytics } from "@xsaas/saas-server/composition/analytics/commerce.ts";
import { getStripe } from "@xsaas/saas-server/modules/billing/stripe.ts";
/** @aiPurpose Native D1 examples join onboarding, discounts, bounded referral rebates, invoice recovery and original Billing assets. */
import { validateCampaignPackage } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { createApplicationPromotionClaims } from "@xsaas/saas-server/composition/promotion/index.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { resolveSubscriptionPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import { env } from "cloudflare:workers";
import { and, eq, inArray } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable, teamTable } from "@xsaas/app/db/schema.ts";
import { billingBucketTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingPurchaseTable, billingSourceTable, billingPaymentFactTable, billingCommerceRequestTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { commercePaymentHistoryTable, commercePaymentSnapshotTable, promotionCheckoutAdmissionTable, promotionClaimTable, promotionEnrollmentTable, promotionRegistrationTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { getCatalogRegistry, createCatalogRegistry, type ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { PAID_PLAN_IDS } from "@xsaas/app/config/constants/plans.ts";
import { TEAM_ADDON_IDS } from "@xsaas/app/config/constants/addons.ts";
import { startCheckout, handleCommerceStripeEvent, recoverPaidPurchases, createTrustedPaymentReader, syncBuyerHistory, readPurchaseOrderFacts, persistPaymentSnapshot, type TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/index.ts";
import { canonicalPaymentId } from "@xsaas/saas-server/modules/billing/commerce/facts/normalize.ts";
import { ensureDueGrants, grantPackage } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { anchoredBoundary } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";
import { createBillingLedger, PROMOTION_SOURCE_SCOPE_KEY, promotionSourceRequestKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createPromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { createApplicationDiscountResourcesService } from "@xsaas/saas-server/composition/promotion/discounts.ts";
import { createPromotionOnboardingService } from "@xsaas/saas-server/modules/promotion/onboarding/service.ts";
import { createRegistrationAccount } from "./helpers/promotion-auth";
import { createPromotionReferralsService } from "@xsaas/saas-server/modules/promotion/referrals/service.ts";
import { createApplicationReferralPaymentRecovery } from "@xsaas/saas-server/composition/promotion/maintenance.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import { resolveLegacyCheckoutProduct } from "@xsaas/saas-server/modules/promotion/discounts/checkout/legacy-product.ts";
import { getAddonPriceId, getPlanPriceId } from "@xsaas/saas-server/modules/billing/subscriptions/prices.ts";
import type { CampaignTerms, PromotionActor } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type Stripe from "stripe";
import { COMBINED_PRODUCT_ID, COMBINED_PRICE_ID, COMBINED_DISCOUNT_BASIS_POINTS, createCommerceStripeTransport } from "./helpers/promotion-commerce-fixture";
import type { LegacyPriceFixture } from "./helpers/promotion-commerce-fixture";

const DAY_MS = 86_400_000;
const WAIT_SECONDS = 7 * 86_400;
const PAYMENT_WINDOW_SECONDS = 90 * 86_400;
const WELCOME_QUANTITY = 100;
const REBATE_MINOR_DENOMINATOR = 10;
const REBATE_MAXIMUM_QUANTITY = 1000;
let activeStripeTransport: typeof fetch | undefined;
const forwardingStripeFetch: typeof fetch = (input, init) => {
  if (!activeStripeTransport) {
    throw new Error("combined_stripe_transport_outside_test");
  }
  return activeStripeTransport(input, init);
};
const registry = getCatalogRegistry();
const recipe = findCreditRecipe();
const legacyPriceEnvironment = Object.fromEntries([
  ...PAID_PLAN_IDS.map((planId) => `STRIPE_PRICE_${planId.toUpperCase().replaceAll("-", "_")}`),
  ...TEAM_ADDON_IDS.map((addonId) => `STRIPE_PRICE_ADDON_${addonId.toUpperCase().replaceAll("-", "_")}`),
].map((key) => [key, `price_synthetic_pb_${key.toLowerCase()}`]));
configureLegacyPriceFixtures();
const legacyPrices = findLegacyPrices();
const saleProducts = registry.document.sales.map((sale) => registry.getProduct(sale.product));
const product = saleProducts.find((candidate) => candidate.kind === "subscription" && candidate.price.interval === "month"
  && candidate.price.amountMinor >= 400 && legacyPrices.some((item) => sameProduct({ left: item.product, right: candidate })))
  ?? saleProducts.find((candidate) => candidate.kind === "subscription" && candidate.price.interval === "month" && candidate.price.amountMinor >= 400);
const eligibleLegacyPrice = product && legacyPrices.find((item) => sameProduct({ left: item.product, right: product }));
const mixedLegacyPrice = product && legacyPrices.find((item) => !sameProduct({ left: item.product, right: product }) && item.product.price.currency === product.price.currency);
const nativeCatalog = nativeRecoveryCatalog();

afterEach(() => {
  activeStripeTransport = undefined;
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test.skipIf(!recipe || !product)("PB-COMBINED-01/PB-REFUND-01/PB-RECOVERY-01: welcome, adopted code and frozen rebate conserve original D1 assets", async () => {
  const fixture = await prepareCombined();
  const { db, buyer, referrer, campaigns, rebateCampaign, discountCampaign, welcomeReward, enrollment, transport, paidAt, runtime, purchase, paymentId } = fixture;
  const expectedQuantity = Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(transport.cashMinor / REBATE_MINOR_DENOMINATOR));
  const originalDeadline = enrollment.startsAt + PAYMENT_WINDOW_SECONDS * 1000;
  expect(enrollment).toMatchObject({ userId: buyer.userId, campaignRevision: 1, sourceKind: "payment",
    targetUserId: referrer.userId, workspaceId: referrer.personalWorkspaceId,
    paymentsUntil: originalDeadline });
  expect(originalDeadline).toBeGreaterThan(rebateCampaign.draft.endsAt);
  expect(paidAt).toBeGreaterThan(rebateCampaign.draft.endsAt);
  expect(welcomeReward).toMatchObject({ targetUserId: buyer.userId, workspaceId: buyer.personalWorkspaceId, quantity: WELCOME_QUANTITY });
  const [registration] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, buyer.userId));
  expect(registration).toMatchObject({ referrerUserId: referrer.userId, referrerWorkspaceId: referrer.personalWorkspaceId });

  const [admission] = await db.select().from(promotionCheckoutAdmissionTable).where(eq(promotionCheckoutAdmissionTable.providerObjectId, purchase.checkoutSessionId!));
  expect(admission.snapshot).toMatchObject({ campaignId: discountCampaign.campaignId, campaignRevision: 1,
    productRef: fixture.productRef, promotionCodeId: "promo_pb_combined", expectedDiscountMinor: transport.discountMinor,
    expectedTotalMinor: transport.cashMinor, combinesWithReferral: true });
  expect(purchase.discountSnapshot).toEqual(admission.snapshot);
  expect(await db.select().from(billingPurchaseTable).where(eq(billingPurchaseTable.id, purchase.id))).toHaveLength(1);
  const checkoutWrites = transport.requests.filter((request) => request.method === "POST" && request.path === "/v1/checkout/sessions");
  expect(checkoutWrites).toHaveLength(2);
  expect(checkoutWrites[0]).toEqual(checkoutWrites[1]);
  expect(checkoutWrites[0].key).toBe(`billing-purchase:${purchase.id}`);
  const checkoutForm = new URLSearchParams(checkoutWrites[0].body);
  expect([...checkoutForm.keys()].filter((key) => key.startsWith("discounts["))).toEqual(["discounts[0][promotion_code]"]);
  expect(checkoutForm.get("discounts[0][promotion_code]")).toBe("promo_pb_combined");
  const couponForm = new URLSearchParams(transport.requests.find((request) => request.method === "POST" && request.path === "/v1/coupons")!.body);
  expect(couponForm.get("duration")).toBe("once");
  expect(couponForm.get("max_redemptions")).toBe("10");
  expect(Number(couponForm.get("redeem_by"))).toBeGreaterThan(Math.floor(fixture.paidAt / 1000));
  const promotionCodeForm = new URLSearchParams(transport.requests.find((request) => request.method === "POST" && request.path === "/v1/promotion_codes")!.body);
  expect(promotionCodeForm.get("max_redemptions")).toBe("10");
  expect(Number(promotionCodeForm.get("expires_at"))).toBeGreaterThan(Math.floor(fixture.paidAt / 1000));

  // The first observed provider cash is incomplete. Actual history must finish before first-N admission.
  transport.state.unknownCash = true;
  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_unknown", at: paidAt }), runtime: { ...runtime, now: paidAt }, stripe: await getStripe(), scope: fixture.transport.scope });
  const reader = createTrustedPaymentReader({ runtime });
  expect(await reader.getPayment({ paymentId })).toMatchObject({ completeness: "review", eligibleCashMinor: null });
  await completeHistory({ fixture });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => paidAt + 5000 }).reconcile({ buyerId: buyer.userId, now: paidAt + 5000, syncHistory: false });
  const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
  expect(await receiptFor({ fixture, store })).toMatchObject({ decision: { status: "review", code: "unknown_amount" }, rewardId: null });
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId))).toHaveLength(0);

  transport.state.unknownCash = false;
  const paid = paidEvent({ id: "evt_pb_paid", at: paidAt });
  await handleCommerceStripeEvent({ event: paid, runtime: { ...runtime, now: paidAt + 6000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await handleCommerceStripeEvent({ event: paid, runtime: { ...runtime, now: paidAt + 7000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  expect(await reader.getPayment({ paymentId })).toMatchObject({ paymentId, purchaseId: purchase.id,
    buyerId: buyer.userId, target: { workspaceId: buyer.personalWorkspaceId }, state: "paid", completeness: "complete",
    grossMinor: transport.grossMinor, discountMinor: transport.discountMinor, cashPaidMinor: transport.cashMinor,
    eligibleCashMinor: transport.cashMinor, eligibleRefundedMinor: 0, discountAllowsReferral: true,
    discounts: [{ couponId: admission.snapshot!.couponId, promotionCodeId: "promo_pb_combined", amountMinor: transport.discountMinor }] });
  expect(await db.select().from(commercePaymentSnapshotTable).where(and(eq(commercePaymentSnapshotTable.paymentId, paymentId), eq(commercePaymentSnapshotTable.eventId, paid.id)))).toHaveLength(1);
  const history = await reader.listPayments({ buyerId: buyer.userId, scope: transport.scope });
  expect(history).toMatchObject({ historyComplete: true, nextCursor: null });
  expect(history.payments).toHaveLength(1);
  expect(history.completeThrough).toBeGreaterThanOrEqual(paidAt);
  const order = (await readPurchaseOrderFacts({ purchases: [purchase], runtime })).get(purchase.id);
  expect(order).toMatchObject({ purchaseId: purchase.id, completeness: "complete",
    expected: { grossMinor: transport.grossMinor, discountMinor: transport.discountMinor, totalBeforeTaxMinor: transport.cashMinor },
    payments: [{ paymentId, cashPaidMinor: transport.cashMinor, discountState: "applied", comparison: "match", completeness: "complete" }] });

  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => paidAt + 8000 }).reconcile({ buyerId: buyer.userId, now: paidAt + 8000, syncHistory: false });
  const waiting = await receiptFor({ fixture, store });
  expect(waiting).toMatchObject({ canonicalPaymentId: paymentId, admissionAttempted: true, admissionFailure: null,
    decision: { status: "waiting", award: { ordinal: 1, originalEligibleMinor: transport.cashMinor, originalQuantity: expectedQuantity, revokeQuantity: 0 } } });
  expect(waiting.rewardId).not.toBeNull();
  const rewardId = waiting.rewardId!;
  const [claim] = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId));
  expect(claim).toMatchObject({ actorUserId: buyer.userId, targetUserId: referrer.userId, workspaceId: referrer.personalWorkspaceId,
    campaignRevision: 1, ruleKey: "rebate", sourceKind: "payment", sourceId: paymentId, budgetUnits: expectedQuantity,
    requestKey: await store.getRequestKey({ identity: waiting.identity }) });
  const [reward] = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId));
  const dueAt = paidAt + WAIT_SECONDS * 1000;
  expect(reward).toMatchObject({ claimId: claim.claimId, campaignRevision: enrollment.campaignRevision,
    workspaceId: referrer.personalWorkspaceId, targetUserId: referrer.userId, quantity: expectedQuantity, status: "pending", startsAt: dueAt });
  expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => dueAt - 1 }).fulfill({ rewardId })).toMatchObject({ status: "pending" });
  expect(await db.select().from(billingGrantTable).where(eq(billingGrantTable.sourceId, rewardId))).toHaveLength(0);

  // A later release and closed acquisition window cannot rewrite the accepted enrollment or its first-payment budget.
  const changed = accepted(await campaigns.updateDraft({ campaignId: rebateCampaign.campaignId,
    expectedVersion: rebateCampaign.draftVersion, terms: { ...rebateCampaign.draft, rules: rebateCampaign.draft.rules.map((rule) => ({
      ...rule, referralPayment: { ...rule.referralPayment!, paymentWindowSeconds: 1, combinesWithDiscount: false },
    })) }, now: paidAt + 9000 }));
  accepted(await campaigns.publish({ campaignId: changed.campaignId, expectedVersion: changed.draftVersion, now: paidAt + 9000 }));
  accepted(await campaigns.setState({ campaignId: changed.campaignId, state: "ended", now: paidAt + 9000 }));
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => dueAt }).reconcile({ buyerId: buyer.userId, now: dueAt, syncHistory: false });
  expect(await receiptFor({ fixture, store })).toMatchObject({ rewardId, enrollment: { campaignRevision: 1, paymentsUntil: originalDeadline }, decision: { status: "eligible" } });
  const rewards = createApplicationPromotionRewards({ database: env.D1_DB, now: () => dueAt });
  expect(await rewards.fulfill({ rewardId })).toMatchObject({ status: "succeeded" });
  const assets = await assertSourceAssets({ sourceId: rewardId, expectedAvailable: expectedQuantity * fixture.recipe.effect.amount, expectedReversed: 0 });
  const originalGrantId = assets.grant.grantId;
  expect(assets.grant).toMatchObject({ workspaceId: referrer.personalWorkspaceId, packageId: fixture.recipe.packageRef.id,
    packageRevision: fixture.recipe.packageRef.revision, startsAt: dueAt, expiresAt: dueAt + fixture.recipe.expiryDays * DAY_MS });
  expect((await rewards.retry({ rewardId }))?.fulfillmentIds).toEqual([assets.fulfillment.id]);

  const unrelated = await grantPackage({ target: { workspaceId: referrer.personalWorkspaceId }, packageRef: fixture.recipe.packageRef,
    startsAt: dueAt, expiresAt: null, actorId: "synthetic_staff", reason: "PB-COMBINED-01 unrelated balance",
    requestKey: crypto.randomUUID(), runtime: createApplicationBillingRuntime({ database: env.D1_DB, now: dueAt }) });
  expect(unrelated.fulfillments).toHaveLength(1);
  expect(unrelated.fulfillments[0].status).toBe("succeeded");
  const [unrelatedBucket] = await db.select().from(billingBucketTable).where(eq(billingBucketTable.grantId, unrelated.fulfillments[0].grantId!));

  const partialMinor = Math.floor(transport.cashMinor / 3);
  const retainedQuantity = Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor((transport.cashMinor - partialMinor) / REBATE_MINOR_DENOMINATOR));
  transport.refundTo({ cumulativeMinor: partialMinor, occurredAt: dueAt + 1000 });
  const partial = refundEvent({ id: "evt_pb_partial", at: dueAt + 1000 });
  await handleCommerceStripeEvent({ event: partial, runtime: { ...runtime, now: dueAt + 1000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => dueAt + 2000 }).reconcile({ buyerId: buyer.userId, now: dueAt + 2000, syncHistory: false });
  expect(await receiptFor({ fixture, store })).toMatchObject({ rewardId, cumulativeRevokeQuantity: expectedQuantity - retainedQuantity, reversalStatus: "succeeded" });
  await assertSourceAssets({ sourceId: rewardId, expectedAvailable: retainedQuantity * fixture.recipe.effect.amount,
    expectedReversed: (expectedQuantity - retainedQuantity) * fixture.recipe.effect.amount });
  const entriesAfterPartial = await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.bucketId, assets.bucket.bucketId));
  await handleCommerceStripeEvent({ event: partial, runtime: { ...runtime, now: dueAt + 3000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => dueAt + 4000 }).reconcile({ buyerId: buyer.userId, now: dueAt + 4000, syncHistory: false });
  expect(await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.bucketId, assets.bucket.bucketId))).toEqual(entriesAfterPartial);

  transport.refundTo({ cumulativeMinor: transport.cashMinor, occurredAt: dueAt + 5000 });
  await handleCommerceStripeEvent({ event: refundEvent({ id: "evt_pb_full", at: dueAt + 5000 }), runtime: { ...runtime, now: dueAt + 5000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => dueAt + 6000 }).reconcile({ buyerId: buyer.userId, now: dueAt + 6000, syncHistory: false });
  expect(await receiptFor({ fixture, store })).toMatchObject({ rewardId, originalAward: { originalQuantity: expectedQuantity, ordinal: 1 },
    cumulativeRevokeQuantity: expectedQuantity, reversalStatus: "succeeded" });
  const reversed = await assertSourceAssets({ sourceId: rewardId, expectedAvailable: 0, expectedReversed: expectedQuantity * fixture.recipe.effect.amount });
  expect(reversed.grant.grantId).toBe(originalGrantId);
  expect(await db.select().from(billingBucketTable).where(eq(billingBucketTable.bucketId, unrelatedBucket.bucketId))).toEqual([unrelatedBucket]);
  await assertSourceAssets({ sourceId: welcomeReward.rewardId, expectedReversed: 0 });
  const claims = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId));
  expect(claims).toHaveLength(1);
  expect(claims.reduce((total, item) => total + item.budgetUnits, 0)).toBe(expectedQuantity);
}, 30_000);

// State/identity and source-only acceptance boundary: .controller/promotion/verification/integration/third-invoice-recovery.md.
test.skipIf(!recipe || !product || !nativeCatalog).each([
  { type: "invoice.payment_failed", state: "failed" },
  { type: "invoice.payment_action_required", state: "pending" },
] as const)("PB-RECOVERY-03: frozen N=2 excludes the same third original invoice after $type recovery", async ({ type, state }) => {
  if (!nativeCatalog) {
    throw new Error("combined_native_catalog_missing");
  }
  const fixture = await prepareCombined({ firstPayments: 2, nativeRenewals: true });
  const { db, buyer, referrer, enrollment, rebateCampaign, transport, runtime, purchase, paidAt } = fixture;
  const reader = createTrustedPaymentReader({ runtime });
  const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
  const secondAt = anchoredBoundary({ anchor: paidAt, offset: 1, interval: "month" });
  const thirdAt = anchoredBoundary({ anchor: paidAt, offset: 2, interval: "month" });
  const firstTwo = [
    { invoiceId: "in_pb_combined", at: paidAt, cash: transport.cashMinor },
    { invoiceId: "in_pb_native_second", at: secondAt, cash: transport.grossMinor },
  ];
  const retainedAwards = [];
  let purchasedAssets: Awaited<ReturnType<typeof assertSourceAssets>> | undefined;
  const [creditEffect] = nativeCatalog.purchasedRecipe.effects;
  if (creditEffect.kind !== "credit_grant") {
    throw new Error("combined_native_credit_recipe_missing");
  }
  for (const [index, invoice] of firstTwo.entries()) {
    if (index === 1) {
      transport.addNativeRenewal({ invoiceId: invoice.invoiceId, cycle: 1, paidAt: invoice.at });
    }
    const event = paidEvent({ id: `evt_pb_native_paid_${index + 1}`, at: invoice.at, invoiceId: invoice.invoiceId });
    const paymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: invoice.invoiceId });
    await handleCommerceStripeEvent({ event: event, runtime: { ...runtime, now: invoice.at }, stripe: await getStripe(), scope: fixture.transport.scope });
    await handleCommerceStripeEvent({ event: event, runtime: { ...runtime, now: invoice.at + 1000 }, stripe: await getStripe(), scope: fixture.transport.scope });
    await completeHistory({ fixture, now: invoice.at + 4000, restart: index === 1 });
    expect(await reader.getPayment({ paymentId })).toMatchObject({ paymentId, invoiceId: invoice.invoiceId,
      source: "native_checkout", buyerId: buyer.userId, target: { workspaceId: buyer.personalWorkspaceId },
      purchaseId: purchase.id, customerId: transport.customerId, subscriptionId: purchase.subscriptionId,
      checkoutSessionId: index === 0 ? purchase.checkoutSessionId : null,
      state: "paid", paidAt: invoice.at, completeness: "complete", reviewReasons: [],
      cashPaidMinor: invoice.cash, eligibleCashMinor: invoice.cash, eligibleRefundedMinor: 0,
      discountMinor: index === 0 ? transport.discountMinor : 0 });
    await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => invoice.at + 5000 }).reconcile({ buyerId: buyer.userId, now: invoice.at + 5000, syncHistory: false });
    const receipt = await receiptFor({ fixture, store, canonicalPaymentId: paymentId });
    const quantity = Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(invoice.cash / REBATE_MINOR_DENOMINATOR));
    const dueAt = invoice.at + WAIT_SECONDS * 1000;
    expect(receipt).toMatchObject({ rewardId: expect.any(String), admissionAttempted: true, admissionFailure: null,
      enrollment: { campaignRevision: 1, paymentsUntil: enrollment.paymentsUntil, rule: { firstPayments: 2 } },
      decision: { status: "waiting", award: { ordinal: index + 1, originalEligibleMinor: invoice.cash, originalQuantity: quantity, availableAt: dueAt } } });
    const rewardId = receipt.rewardId!;
    const [claim] = await db.select().from(promotionClaimTable).where(and(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId), eq(promotionClaimTable.sourceId, paymentId)));
    expect(claim).toMatchObject({ actorUserId: buyer.userId, targetUserId: referrer.userId, workspaceId: referrer.personalWorkspaceId,
      campaignRevision: 1, ruleKey: "rebate", sourceKind: "payment", sourceId: paymentId, budgetUnits: quantity,
      requestKey: await store.getRequestKey({ identity: receipt.identity }) });
    const [pending] = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId));
    expect(pending).toMatchObject({ claimId: claim.claimId, quantity, startsAt: dueAt, status: "pending" });
    expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => dueAt - 1 }).fulfill({ rewardId })).toMatchObject({ status: "pending" });
    expect(await db.select().from(billingGrantTable).where(eq(billingGrantTable.sourceId, rewardId))).toHaveLength(0);
    await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => dueAt }).reconcile({ buyerId: buyer.userId, now: dueAt, syncHistory: false });
    expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => dueAt }).fulfill({ rewardId })).toMatchObject({ status: "succeeded", displayState: "credited" });
    const assets = await assertSourceAssets({ sourceId: rewardId, expectedAvailable: quantity * fixture.recipe.effect.amount, expectedReversed: 0 });
    expect(assets.grant).toMatchObject({ workspaceId: referrer.personalWorkspaceId, startsAt: dueAt,
      expiresAt: dueAt + fixture.recipe.expiryDays * DAY_MS });
    const [reward] = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId));
    retainedAwards.push({ paymentId, claim, reward, assets });
    const currentPurchased = await assertSourceAssets({ sourceKind: "purchase", sourceId: purchase.id,
      expectedAvailable: creditEffect.amount * purchase.quantity, expectedReversed: 0 });
    if (purchasedAssets) {
      expect(currentPurchased).toEqual(purchasedAssets);
    } else {
      purchasedAssets = currentPurchased;
    }
  }

  const thirdInvoiceId = "in_pb_native_third";
  const thirdPaymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: thirdInvoiceId });
  transport.addNativeRenewal({ invoiceId: thirdInvoiceId, cycle: 2, paidAt: null });
  const failure = { id: "evt_pb_native_attempt", object: "event", type, created: Math.floor(thirdAt / 1000) + 2, livemode: false,
    data: { object: { id: thirdInvoiceId, object: "invoice" } } } as Stripe.Event;
  await handleCommerceStripeEvent({ event: failure, runtime: { ...runtime, now: thirdAt + 2000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await handleCommerceStripeEvent({ event: failure, runtime: { ...runtime, now: thirdAt + 3000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await completeHistory({ fixture, now: thirdAt + 5000, restart: true });
  expect(await reader.getPayment({ paymentId: thirdPaymentId })).toMatchObject({ paymentId: thirdPaymentId, invoiceId: thirdInvoiceId,
    purchaseId: purchase.id, customerId: transport.customerId, subscriptionId: purchase.subscriptionId, checkoutSessionId: null,
    state, paidAt: null, cashPaidMinor: 0, eligibleCashMinor: null, eligibleRefundedMinor: null });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => thirdAt + 6000 }).reconcile({ buyerId: buyer.userId, now: thirdAt + 6000, syncHistory: false });
  const beforeHistory = await reader.listPayments({ buyerId: buyer.userId, scope: transport.scope });
  expect(beforeHistory).toMatchObject({ historyComplete: true, nextCursor: null });
  expect(beforeHistory.completeThrough).toBeGreaterThanOrEqual(thirdAt);
  expect(beforeHistory.payments.filter((payment) => payment.state === "paid").map((payment) => payment.paymentId).sort())
    .toEqual(retainedAwards.map((award) => award.paymentId).sort());
  expect((await store.listReceipts({ enrollmentId: enrollment.enrollmentId })).map((receipt) => receipt.canonicalPaymentId).sort())
    .toEqual(retainedAwards.map((award) => award.paymentId).sort());
  const beforeFacts = await db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, purchase.id));
  expect(beforeFacts).toHaveLength(2);
  expect(beforeFacts.every((row) => row.fact.invoiceId !== thirdInvoiceId && row.processedAt !== null)).toBe(true);
  const retainedClaims = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId)).orderBy(promotionClaimTable.claimId);
  const retainedRewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, rebateCampaign.campaignId)).orderBy(promotionRewardTable.rewardId);
  expect(retainedClaims).toHaveLength(2);
  expect(retainedRewards).toHaveLength(2);
  expect(await assertSourceAssets({ sourceKind: "purchase", sourceId: purchase.id,
    expectedAvailable: creditEffect.amount * purchase.quantity, expectedReversed: 0 })).toEqual(purchasedAssets);

  const recoveredAt = thirdAt + 10_000;
  transport.settleNativeRenewal({ invoiceId: thirdInvoiceId, settledAt: recoveredAt });
  // Deliver an older attempt while the provider already shows cash: it still proves no paid time or eligibility.
  const lateFailure = { ...failure, id: "evt_pb_native_late_attempt", created: Math.floor(thirdAt / 1000) + 1 };
  await handleCommerceStripeEvent({ event: lateFailure, runtime: { ...runtime, now: recoveredAt }, stripe: await getStripe(), scope: fixture.transport.scope });
  const [lateSnapshot] = await db.select().from(commercePaymentSnapshotTable).where(and(eq(commercePaymentSnapshotTable.paymentId, thirdPaymentId), eq(commercePaymentSnapshotTable.eventId, lateFailure.id)));
  expect(lateSnapshot.snapshot).toMatchObject({ state, paidAt: null, cashPaidMinor: transport.grossMinor,
    eligibleCashMinor: null, eligibleRefundedMinor: null });
  expect(await reader.getPayment({ paymentId: thirdPaymentId })).toMatchObject({ state, paidAt: null, eligibleCashMinor: null });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => recoveredAt }).reconcile({ buyerId: buyer.userId, now: recoveredAt, syncHistory: false });
  expect((await store.listReceipts({ enrollmentId: enrollment.enrollmentId })).map((receipt) => receipt.canonicalPaymentId).sort())
    .toEqual(retainedAwards.map((award) => award.paymentId).sort());
  expect(await db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, purchase.id))).toEqual(beforeFacts);
  const paid = paidEvent({ id: "evt_pb_native_recovered", at: recoveredAt, invoiceId: thirdInvoiceId });
  await handleCommerceStripeEvent({ event: paid, runtime: { ...runtime, now: recoveredAt + 1000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await completeHistory({ fixture, now: recoveredAt + 5000, restart: true });
  const recovered = await reader.getPayment({ paymentId: thirdPaymentId });
  expect(recovered).toMatchObject({ paymentId: thirdPaymentId, invoiceId: thirdInvoiceId, purchaseId: purchase.id,
    customerId: transport.customerId, subscriptionId: purchase.subscriptionId, checkoutSessionId: null,
    source: "native_checkout", state: "paid", paidAt: recoveredAt, completeness: "complete", reviewReasons: [],
    eligibleCashMinor: transport.grossMinor, eligibleRefundedMinor: 0,
    paymentIntentIds: [`pi_${thirdInvoiceId}`], chargeIds: [`ch_${thirdInvoiceId}`] });
  const paidHistory = await reader.listPayments({ buyerId: buyer.userId, scope: transport.scope });
  expect(paidHistory).toMatchObject({ historyComplete: true, nextCursor: null });
  expect(paidHistory.completeThrough).toBeGreaterThanOrEqual(recoveredAt);
  expect(paidHistory.payments.filter((payment) => payment.state === "paid").sort((left, right) => left.paidAt! - right.paidAt!)
    .map((payment) => payment.paymentId)).toEqual([...retainedAwards.map((award) => award.paymentId), thirdPaymentId]);

  for (const pass of [0, 1]) {
    const now = recoveredAt + 6000 + pass * 10_000;
    await handleCommerceStripeEvent({ event: paid, runtime: { ...runtime, now }, stripe: await getStripe(), scope: fixture.transport.scope });
    await handleCommerceStripeEvent({ event: { ...failure, id: `evt_pb_native_after_paid_${pass}` }, runtime: { ...runtime, now }, stripe: await getStripe(), scope: fixture.transport.scope });
    for (const [index, invoice] of firstTwo.entries()) {
      await handleCommerceStripeEvent({ event: paidEvent({ id: `evt_pb_native_paid_${index + 1}`, at: invoice.at, invoiceId: invoice.invoiceId }), runtime: { ...runtime, now }, stripe: await getStripe(), scope: fixture.transport.scope });
    }
    await expect(recoverPaidPurchases({ target: { workspaceId: buyer.personalWorkspaceId }, runtime: { ...runtime, now } })).resolves.toBe(0);
    await expect(ensureDueGrants({ target: { workspaceId: buyer.personalWorkspaceId }, runtime: { ...runtime, now } })).resolves.toBe(0);
    await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => now }).reconcile({ buyerId: buyer.userId, now: now, syncHistory: false });
    expect(await receiptFor({ fixture, store, canonicalPaymentId: thirdPaymentId })).toMatchObject({ originalAward: null,
      decision: { status: "ineligible", code: "payment_limit" }, rewardId: null, admissionAttempted: false, admissionFailure: null });
    const receipts = await store.listReceipts({ enrollmentId: enrollment.enrollmentId });
    expect(receipts).toHaveLength(3);
    expect(receipts.filter((receipt) => receipt.rewardId !== null).map((receipt) => receipt.rewardId).sort())
      .toEqual(retainedAwards.map((award) => award.reward.rewardId).sort());
    for (const [index, award] of retainedAwards.entries()) {
      expect(await receiptFor({ fixture, store, canonicalPaymentId: award.paymentId })).toMatchObject({ rewardId: award.reward.rewardId,
        originalAward: { ordinal: index + 1 }, cumulativeRevokeQuantity: 0 });
      const expired = award.assets.grant.expiresAt! <= now;
      expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => now }).fulfill({ rewardId: award.reward.rewardId }))
        .toMatchObject({ status: "succeeded", displayState: expired ? "expired" : "credited", assetExpiresAt: award.assets.grant.expiresAt });
      // Time affects spendability; an unswept original bucket and its five ledger components remain durable evidence.
      expect(await assertSourceAssets({ sourceId: award.reward.rewardId, expectedReversed: 0 })).toEqual(award.assets);
    }
    const balances = await createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => now }).getBalanceSummary({ target: { workspaceId: referrer.personalWorkspaceId } });
    const expectedLive = retainedAwards.filter((award) => award.assets.grant.expiresAt! > now)
      .reduce((total, award) => total + award.assets.bucket.available, 0);
    expect(balances.reduce((total, balance) => total + balance.available, 0)).toBe(expectedLive);
    expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId)).orderBy(promotionClaimTable.claimId)).toEqual(retainedClaims);
    expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, rebateCampaign.campaignId)).orderBy(promotionRewardTable.rewardId)).toEqual(retainedRewards);
    expect(await assertSourceAssets({ sourceKind: "purchase", sourceId: purchase.id,
      expectedAvailable: creditEffect.amount * purchase.quantity, expectedReversed: 0 })).toEqual(purchasedAssets);
    const facts = await db.select().from(billingPaymentFactTable).where(eq(billingPaymentFactTable.purchaseId, purchase.id));
    expect(facts).toHaveLength(3);
    expect(new Set(facts.map((row) => row.coverageKey)).size).toBe(3);
    expect(facts.filter((row) => row.fact.invoiceId === thirdInvoiceId)).toMatchObject([{ processedAt: expect.any(Number), fact: {
      customerId: transport.customerId, subscriptionId: purchase.subscriptionId, checkoutSessionId: purchase.checkoutSessionId,
      coverageStart: thirdAt, coverageEnd: anchoredBoundary({ anchor: paidAt, offset: 3, interval: "month" }), anchor: paidAt,
    } }]);
    expect(await reader.getPayment({ paymentId: thirdPaymentId })).toEqual(recovered);
  }
  expect(await db.select().from(billingPurchaseTable).where(eq(billingPurchaseTable.workspaceId, buyer.personalWorkspaceId))).toMatchObject([{
    id: purchase.id, checkoutSessionId: purchase.checkoutSessionId, customerId: transport.customerId, subscriptionId: purchase.subscriptionId, status: "paid",
  }]);
  const snapshots = await db.select().from(commercePaymentSnapshotTable).where(eq(commercePaymentSnapshotTable.paymentId, thirdPaymentId));
  expect(snapshots.filter((row) => row.eventId === failure.id)).toHaveLength(1);
  expect(snapshots.filter((row) => row.eventId === paid.id)).toHaveLength(1);
  expect(snapshots.filter((row) => row.snapshot.state !== "paid").every((row) => row.snapshot.paidAt === null
    && row.snapshot.eligibleCashMinor === null && row.snapshot.eligibleRefundedMinor === null)).toBe(true);
  expect(transport.requests.filter((request) => request.path === "/v1/invoices").every((request) => {
    const query = new URLSearchParams(request.query);
    return query.get("customer") === transport.customerId && query.has("created[lte]");
  })).toBe(true);
}, 30_000);

test.skipIf(!recipe || !product || !eligibleLegacyPrice || !mixedLegacyPrice)("PB-COMBINED-01: duplicate identity, first-N, exact deadline and mapped mixed products", async () => {
  if (!eligibleLegacyPrice || !mixedLegacyPrice) {
    throw new Error("combined_legacy_product_prerequisites_missing");
  }
  const fixture = await prepareCombined();
  const { db, buyer, rebateCampaign, enrollment, transport, paidAt, runtime, paymentId } = fixture;
  const deadline = enrollment.paymentsUntil!;
  const nPlusOnePaymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: "in_pb_n_plus_one" });
  const mixedPaymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: "in_pb_mixed" });
  const deadlinePaymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: "in_pb_deadline" });
  transport.state.unknownCash = false;
  transport.addLegacyInvoice({ invoiceId: "in_pb_n_plus_one", paymentIntentId: "pi_pb_n_plus_one", chargeId: "ch_pb_n_plus_one",
    subscriptionId: "sub_pb_n_plus_one", paidAt: paidAt + 1000,
    lines: [{ product: legacyPriceFixture(eligibleLegacyPrice), grossMinor: transport.grossMinor }] });
  transport.addLegacyInvoice({ invoiceId: "in_pb_mixed", paymentIntentId: "pi_pb_mixed", chargeId: "ch_pb_mixed",
    subscriptionId: "sub_pb_mixed", paidAt: paidAt + 2000,
    lines: [{ product: legacyPriceFixture(eligibleLegacyPrice), grossMinor: transport.grossMinor },
      { product: legacyPriceFixture(mixedLegacyPrice), grossMinor: mixedLegacyPrice.product.price.amountMinor }] });
  transport.addLegacyInvoice({ invoiceId: "in_pb_deadline", paymentIntentId: "pi_pb_deadline", chargeId: "ch_pb_deadline",
    subscriptionId: "sub_pb_deadline", paidAt: deadline,
    lines: [{ product: legacyPriceFixture(eligibleLegacyPrice), grossMinor: transport.grossMinor }] });

  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_identity_first", at: paidAt }), runtime: { ...runtime, now: paidAt + 1000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_identity_replay", at: paidAt }), runtime: { ...runtime, now: paidAt + 2000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await completeHistory({ fixture });

  const reader = createTrustedPaymentReader({ runtime });
  const paymentRows = await db.select().from(commercePaymentSnapshotTable).where(eq(commercePaymentSnapshotTable.paymentId, paymentId));
  expect(paymentRows).toHaveLength(3);
  expect(paymentRows.map((row) => row.eventId)).toEqual(expect.arrayContaining(["evt_pb_identity_first", "evt_pb_identity_replay"]));
  const history = await reader.listPayments({ buyerId: buyer.userId, scope: transport.scope });
  expect(history).toMatchObject({ historyComplete: true, nextCursor: null });
  expect(history.payments).toHaveLength(3);
  expect(history.payments.map((payment) => payment.paymentId)).toEqual(expect.arrayContaining([paymentId, nPlusOnePaymentId, mixedPaymentId]));
  expect(await reader.getPayment({ paymentId: nPlusOnePaymentId })).toMatchObject({ source: "legacy_subscription", purchaseId: null,
    productRefs: [fixture.productRef], paidAt: paidAt + 1000, state: "paid", completeness: "complete", eligibleCashMinor: transport.grossMinor });
  expect(await reader.getPayment({ paymentId: mixedPaymentId })).toMatchObject({ source: "legacy_subscription", purchaseId: null,
    productRefs: expect.arrayContaining([fixture.productRef, { id: mixedLegacyPrice.product.id, revision: mixedLegacyPrice.product.revision }]),
    state: "paid", completeness: "complete" });
  expect((await reader.getPayment({ paymentId: mixedPaymentId }))?.productRefs).toHaveLength(2);

  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => paidAt + 8000 }).reconcile({ buyerId: buyer.userId, now: paidAt + 8000, syncHistory: false });
  const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
  expect(await receiptFor({ fixture, store })).toMatchObject({ canonicalPaymentId: paymentId,
    decision: { status: "waiting", award: { ordinal: 1 } }, rewardId: expect.any(String) });
  expect(await receiptFor({ fixture, store, canonicalPaymentId: nPlusOnePaymentId })).toMatchObject({
    decision: { status: "ineligible", code: "payment_limit" }, rewardId: null, admissionAttempted: false });
  expect(await receiptFor({ fixture, store, canonicalPaymentId: mixedPaymentId })).toMatchObject({
    decision: { status: "review", code: "unknown_amount" }, rewardId: null, admissionAttempted: false });
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId))).toHaveLength(1);
  expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, rebateCampaign.campaignId))).toHaveLength(1);

  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_exact_deadline", at: deadline, invoiceId: "in_pb_deadline" }), runtime: { ...runtime, now: deadline + 1000 }, stripe: await getStripe(), scope: fixture.transport.scope });
  await completeHistory({ fixture, now: deadline + 5000, restart: true });
  const deadlinePayment = await reader.getPayment({ paymentId: deadlinePaymentId });
  expect(deadlinePayment).not.toBeNull();
  expect(deadlinePayment?.paidAt).toBe(deadline);
  const boundaryHistory = await reader.listPayments({ buyerId: buyer.userId, scope: transport.scope });
  expect(boundaryHistory.completeThrough).toBeGreaterThanOrEqual(deadline);
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => deadline + 7000 }).reconcile({ buyerId: buyer.userId, now: deadline + 7000, syncHistory: false });
  expect(await receiptFor({ fixture, store, canonicalPaymentId: deadlinePaymentId })).toMatchObject({
    decision: { status: "ineligible", code: "outside_terms" }, rewardId: null, admissionAttempted: false });
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId))).toHaveLength(1);
}, 30_000);

test.skipIf(!recipe || !product).each([
  { discountCombinesWithReferral: false, rebateCombinesWithDiscount: true },
  { discountCombinesWithReferral: true, rebateCombinesWithDiscount: false },
])("PB-COMBINED-01: one denied stacking side excludes the cash rebate (%j)", async (permissions) => {
  const fixture = await prepareCombined(permissions);
  fixture.transport.state.unknownCash = false;
  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_nonstacking", at: fixture.paidAt }), runtime: { ...fixture.runtime, now: fixture.paidAt }, stripe: await getStripe(), scope: fixture.transport.scope });
  await completeHistory({ fixture });
  await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => fixture.paidAt + 5000 }).reconcile({ buyerId: fixture.buyer.userId, now: fixture.paidAt + 5000, syncHistory: false });
  const receipt = await receiptFor({ fixture, store: createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") }) });
  expect(receipt).toMatchObject({ decision: { status: "ineligible", code: "discount_excluded" }, rewardId: null, admissionAttempted: false });
  expect(await fixture.db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, fixture.rebateCampaign.campaignId))).toHaveLength(0);
  await assertSourceAssets({ sourceId: fixture.welcomeReward.rewardId, expectedAvailable: WELCOME_QUANTITY * fixture.recipe.effect.amount, expectedReversed: 0 });
}, 30_000);

test.skipIf(!recipe || !product || !nativeCatalog).each([1, 2])(
  "PB-HISTORY-REFRESH-01: %i Session pages preserve the funded first commitment under default runtime",
  async (sessionPages) => {
    const prepared = await prepareDefaultHistoryRefresh({ sessionPages, fundFirst: true });
    const { fixture, store, first, firstAssets, firstReward, secondPaymentId, now } = prepared;
    const { db, buyer, transport, enrollment, rebateCampaign } = fixture;
    const requestStart = transport.requests.length;
    const trace = [];
    for (let pass = 0; pass < 4; pass++) {
      const result = await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => now }).reconcile({ buyerId: buyer.userId, now });
      const [original, renewal, closures, reward] = await Promise.all([
        receiptFor({ fixture, store }), receiptFor({ fixture, store, canonicalPaymentId: secondPaymentId }),
        historyRefreshClosures({ fixture, rewardId: first.rewardId! }),
        db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, first.rewardId!)).get(),
      ]);
      trace.push({ progress: result.history?.status, original, renewal, closures, reward });
    }
    expect(trace.map((row) => row.progress)).toEqual(sessionPages === 1
      ? ["scanning", "complete", "complete", "complete"] : ["scanning", "scanning", "complete", "complete"]);
    // Restart records new observations after the first call's local load; the first receipt is still untouched.
    expect(trace[0].original).toEqual(first);
    expect(trace[0].renewal).toMatchObject({ decision: { status: "review", code: "incomplete_history" }, originalAward: null, rewardId: null });
    const firstProjection = await createTrustedPaymentReader({ runtime: fixture.runtime }).getPayment({ paymentId: fixture.paymentId });
    expect(firstProjection).toMatchObject({ observedAt: now, state: "paid", completeness: "complete", eligibleCashMinor: transport.cashMinor });
    const providerPages = transport.requests.slice(requestStart).filter((request) => request.path === "/v1/checkout/sessions"
      && new URLSearchParams(request.query).get("customer") === transport.customerId);
    expect(providerPages).toHaveLength(sessionPages);
    expect(providerPages.every((request) => new URLSearchParams(request.query).get("limit") === "5")).toBe(true);
    expect(new URLSearchParams(providerPages[0].query).has("starting_after")).toBe(false);
    if (sessionPages === 2) {
      expect(new URLSearchParams(providerPages[1].query).get("starting_after")).toBeTruthy();
    }
    const invoicePages = transport.requests.slice(requestStart).filter((request) => request.path === "/v1/invoices");
    expect(invoicePages).toHaveLength(1);
    const [history] = await db.select().from(commercePaymentHistoryTable).where(eq(commercePaymentHistoryTable.buyerId, buyer.userId));
    expect(history).toMatchObject({ stage: "complete", customerIds: [transport.customerId], cursor: null });
    expect(history.completeThrough).toBeGreaterThanOrEqual(prepared.secondAt);
    const original = await receiptFor({ fixture, store });
    const renewal = await receiptFor({ fixture, store, canonicalPaymentId: secondPaymentId });
    expect(original).toMatchObject({ rewardId: first.rewardId, originalAward: first.originalAward,
      decision: { status: "eligible", award: { ordinal: 1 } } });
    expect(renewal).toMatchObject({ rewardId: expect.any(String), decision: { status: "eligible", award: { ordinal: 2 } } });
    expect(renewal.rewardId).not.toBe(first.rewardId);
    expect(await store.listReceipts({ enrollmentId: enrollment.enrollmentId })).toHaveLength(2);
    expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, rebateCampaign.campaignId))).toHaveLength(2);
    expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, rebateCampaign.campaignId))).toHaveLength(2);
    expect(await assertSourceAssets({ sourceId: first.rewardId!, expectedReversed: 0 })).toEqual(firstAssets);
    // These assertions express the business defect, after all four calls have exposed the entire trace.
    expect.soft(trace.map((row) => ({ receipt: row.original.decision.status, reward: row.reward?.status, closures: row.closures.length })),
      "benign coverage progress must preserve the funded commitment through every call")
      .toEqual(Array.from({ length: 4 }, () => ({ receipt: "eligible", reward: "succeeded", closures: 0 })));
    const rewards = createApplicationPromotionRewards({ database: env.D1_DB, now: () => now });
    expect.soft(await rewards.fulfill({ rewardId: first.rewardId! })).toMatchObject({ status: "succeeded" });
    expect(await rewards.fulfill({ rewardId: renewal.rewardId! })).toMatchObject({ status: "succeeded", displayState: "credited" });
    expect(await assertSourceAssets({ sourceId: first.rewardId!, expectedReversed: 0 })).toEqual(firstAssets);
    await assertSourceAssets({ sourceId: renewal.rewardId!, expectedReversed: 0,
      expectedAvailable: Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(transport.grossMinor / REBATE_MINOR_DENOMINATOR)) * fixture.recipe.effect.amount });
    const [retained] = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, first.rewardId!));
    expect(retained).toMatchObject({ claimId: firstReward!.claimId, quantity: firstReward!.quantity, startsAt: firstReward!.startsAt, expiresAt: firstReward!.expiresAt });
  },
);

test.skipIf(!recipe || !product || !nativeCatalog).each(["refund", "dispute", "identity", "cash"] as const)(
  "PB-HISTORY-REFRESH-NEGATIVE: known %s stops a still-unfunded original commitment during scanning",
  async (kind) => {
    const { fixture, store, first, now } = await prepareDefaultHistoryRefresh({ sessionPages: 2, fundFirst: false });
    const { db, buyer } = fixture;
    expect(await db.select().from(billingGrantTable).where(eq(billingGrantTable.sourceId, first.rewardId!))).toHaveLength(0);
    const firstPass = await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => now }).reconcile({ buyerId: buyer.userId, now });
    expect(firstPass.history?.status).toBe("scanning");
    expect(await historyRefreshClosures({ fixture, rewardId: first.rewardId! })).toHaveLength(0);
    const reader = createTrustedPaymentReader({ runtime: fixture.runtime });
    const original = await reader.getPayment({ paymentId: fixture.paymentId });
    if (!original || original.cashPaidMinor === null) {
      throw new Error("history_negative_requires_original_cash");
    }
    const [chargeId] = original.chargeIds;
    if (!chargeId) {
      throw new Error("history_negative_requires_original_charge");
    }
    // Explicit synthetic trusted observations exercise the immutable intake boundary, not a signed provider test.
    const negative: TrustedPaymentSnapshot = { ...original, eventId: `evt_pb_refresh_known_${kind}`, eventCreatedAt: now, observedAt: now,
      ...(kind === "refund" ? { refundedMinor: original.cashPaidMinor, eligibleRefundedMinor: original.eligibleCashMinor,
        refunds: [{ refundId: "re_pb_refresh_known", chargeId, amountMinor: original.cashPaidMinor, status: "succeeded", occurredAt: now }] }
        : kind === "dispute" ? { disputed: true, disputeIds: ["dp_pb_refresh_known"] }
        : kind === "identity" ? { target: { workspaceId: `${buyer.personalWorkspaceId}-different` } }
        : { cashPaidMinor: original.cashPaidMinor + 1, totalMinor: original.cashPaidMinor + 1 }) };
    await persistPaymentSnapshot({ snapshot: negative, runtime: { ...fixture.runtime, now } });
    const known = await reader.getPayment({ paymentId: fixture.paymentId });
    if (kind === "refund") {
      expect(known?.refundedMinor).toBe(original.cashPaidMinor);
    } else if (kind === "dispute") {
      expect(known).toMatchObject({ disputed: true, completeness: "review" });
    } else {
      expect(known?.reviewReasons).toContain("settled_snapshot_conflict");
    }
    const secondPass = await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => now }).reconcile({ buyerId: buyer.userId, now });
    expect(secondPass.history?.status).toBe("scanning");
    const accepted = await receiptFor({ fixture, store });
    expect(accepted).toMatchObject({ rewardId: first.rewardId, originalAward: first.originalAward });
    expect((await historyRefreshClosures({ fixture, rewardId: first.rewardId! })).length).toBeGreaterThan(0);
    const rewards = createApplicationPromotionRewards({ database: env.D1_DB, now: () => now });
    const stopped = await rewards.fulfill({ rewardId: first.rewardId! });
    expect(["blocked", "canceled"]).toContain(stopped?.status);
    const [sources, grants, buckets, ledger] = await Promise.all([
      db.select().from(billingSourceTable).where(and(eq(billingSourceTable.sourceKind, "promotion"), eq(billingSourceTable.sourceId, first.rewardId!))),
      db.select().from(billingGrantTable).where(eq(billingGrantTable.sourceId, first.rewardId!)),
      db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, fixture.referrer.personalWorkspaceId)),
      db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, fixture.referrer.personalWorkspaceId)),
    ]);
    expect({ sources, grants, buckets, ledger }).toEqual({ sources: [], grants: [], buckets: [], ledger: [] });
    expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, fixture.rebateCampaign.campaignId))).toHaveLength(1);
  },
);

async function prepareDefaultHistoryRefresh({ sessionPages, fundFirst }: { sessionPages: number; fundFirst: boolean }) {
  const fixture = await prepareCombined({ firstPayments: 2, nativeRenewals: true });
  const { db, buyer, transport, runtime, paidAt } = fixture;
  const store = createPromotionReferralPaymentRepo({ database: env.D1_DB.withSession("first-primary") });
  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_refresh_first", at: paidAt }), runtime: { ...runtime, now: paidAt }, stripe: await getStripe(), scope: transport.scope });
  const firstNow = paidAt + WAIT_SECONDS * 1000 + 1000;
  for (let pass = 0; pass < 2; pass++) {
    await createApplicationReferralPaymentRecovery({ database: env.D1_DB, now: () => firstNow }).reconcile({ buyerId: buyer.userId, now: firstNow });
  }
  const first = await receiptFor({ fixture, store });
  expect(first).toMatchObject({ decision: { status: "eligible", award: { ordinal: 1 } }, admissionAttempted: true, rewardId: expect.any(String) });
  let firstAssets: Awaited<ReturnType<typeof assertSourceAssets>> | undefined;
  if (fundFirst) {
    expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => firstNow }).fulfill({ rewardId: first.rewardId! }))
      .toMatchObject({ status: "succeeded", displayState: "credited" });
    firstAssets = await assertSourceAssets({ sourceId: first.rewardId!, expectedReversed: 0,
      expectedAvailable: Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(transport.cashMinor / REBATE_MINOR_DENOMINATOR)) * fixture.recipe.effect.amount });
  }
  const firstReward = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, first.rewardId!)).get();
  const [history] = await db.select().from(commercePaymentHistoryTable).where(eq(commercePaymentHistoryTable.buyerId, buyer.userId));
  expect(history).toMatchObject({ stage: "complete", customerIds: [transport.customerId] });
  const secondAt = anchoredBoundary({ anchor: paidAt, offset: 1, interval: "month" });
  expect(history.completeThrough).toBeLessThan(secondAt);
  if (sessionPages === 2) {
    for (let index = 0; index < 5; index++) {
      transport.addHistorySession({ sessionId: `cs_pb_refresh_expired_${index}`, createdAt: secondAt - 1000 });
    }
  }
  const invoiceId = "in_pb_refresh_second";
  transport.addNativeRenewal({ invoiceId, cycle: 1, paidAt: secondAt });
  await handleCommerceStripeEvent({ event: paidEvent({ id: "evt_pb_refresh_second", at: secondAt, invoiceId }), runtime: { ...runtime, now: secondAt }, stripe: await getStripe(), scope: transport.scope });
  expect(await historyRefreshClosures({ fixture, rewardId: first.rewardId! })).toHaveLength(0);
  return { fixture, store, first, firstAssets, firstReward, secondAt,
    secondPaymentId: canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: invoiceId }), now: secondAt + WAIT_SECONDS * 1000 + 1000 };
}

function historyRefreshClosures({ fixture, rewardId }: { fixture: Awaited<ReturnType<typeof prepareCombined>>; rewardId: string }) {
  return fixture.db.select().from(billingCommerceRequestTable).where(and(eq(billingCommerceRequestTable.scopeKey, PROMOTION_SOURCE_SCOPE_KEY),
    inArray(billingCommerceRequestTable.requestKey, (["hold", "revoke"] as const).map((phase) => promotionSourceRequestKey({ rewardId, phase })))));
}

async function prepareCombined({ discountCombinesWithReferral = true, rebateCombinesWithDiscount = true, firstPayments = 1, nativeRenewals = false }: {
  discountCombinesWithReferral?: boolean; rebateCombinesWithDiscount?: boolean; firstPayments?: 1 | 2; nativeRenewals?: boolean;
} = {}) {
  const selectedProduct = nativeRenewals ? nativeCatalog?.product : product;
  const selectedRegistry = nativeRenewals ? nativeCatalog?.registry : registry;
  if (!recipe || !selectedProduct || !selectedRegistry) {
    throw new Error("combined_catalog_prerequisites_missing");
  }
  const db = getDB();
  const now = Math.floor(Date.now() / 1000) * 1000;
  const paidAt = now + 2 * 3_600_000;
  const transport = createCommerceStripeTransport({ product: selectedProduct, paidAt, nativeRenewals });
  activeStripeTransport = transport.fetch;
  vi.stubGlobal("fetch", forwardingStripeFetch);
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_synthetic_pb_combined");
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_synthetic_pb_combined");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_synthetic_pb_combined");
  vi.stubEnv("STRIPE_ACCOUNT_ID", transport.scope.accountId);
  vi.stubEnv("STRIPE_MODE", "test");
  vi.stubEnv("FEATURE_PROMOTION_ADMISSIONS_ENABLED", "true");
  vi.stubEnv("FEATURE_BILLING_CHECKOUT_ENABLED", "true");
  configureLegacyPriceFixtures();
  const campaigns = createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db, now: Date.now }), now: Date.now, validatePackage: ({ reward }) => validateCampaignPackage({ registry: getCatalogRegistry(), reward }), validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: db.$client }).get }) });
  const productRef = { id: selectedProduct.id, revision: selectedProduct.revision };
  const common = { startsAt: now - 1000, endsAt: now + 3_600_000 };
  const welcomeCampaign = await publish({ campaigns, now, terms: { ...common, name: "PB-COMBINED-01 welcome",
    limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: WELCOME_QUANTITY * 10 },
    rules: [{ key: "welcome", kind: "onboarding", combinesWithReferral: true, conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: recipe.packageRef, quantity: WELCOME_QUANTITY, budgetUnits: WELCOME_QUANTITY, delaySeconds: 0 } }] } });
  const rebateCampaign = await publish({ campaigns, now, terms: { ...common, name: "PB-COMBINED-01 rebate",
    limits: { campaignClaims: firstPayments, userClaims: firstPayments, userPeriodClaims: firstPayments,
      budgetUnits: Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(transport.cashMinor / REBATE_MINOR_DENOMINATOR))
        + (firstPayments - 1) * Math.min(REBATE_MAXIMUM_QUANTITY, Math.floor(transport.grossMinor / REBATE_MINOR_DENOMINATOR)) },
    rules: [{ key: "rebate", kind: "referral_payment", combinesWithReferral: true, conditions: { verifiedOnly: true, personalOnly: true },
      referralPayment: { firstPayments, paymentWindowSeconds: PAYMENT_WINDOW_SECONDS, waitingSeconds: WAIT_SECONDS,
        combinesWithDiscount: rebateCombinesWithDiscount, productRefs: [productRef], reward: { kind: "amount_ratio", packageRef: recipe.packageRef,
          currency: selectedProduct.price.currency, quantityNumerator: 1, minorDenominator: REBATE_MINOR_DENOMINATOR,
          maximumQuantity: REBATE_MAXIMUM_QUANTITY, budgetUnitsPerQuantity: 1 } } }] } });
  const terms: CampaignTerms = { ...common, name: "PB-COMBINED-01 cash discount",
    limits: { campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 0 }, rules: [{ key: "cash", kind: "checkout_discount",
      combinesWithReferral: discountCombinesWithReferral, conditions: { verifiedOnly: true, personalOnly: true, productRefs: [productRef] } }] };
  const draft = accepted(await campaigns.createDraft({ terms, now }));
  const revisionId = checkoutDiscountRevisionId({ campaignId: draft.campaignId, revision: 1, ruleKey: "cash" });
  const resources = await createApplicationDiscountResourcesService({ database: env.D1_DB });
  const couponInput = { scope: transport.scope, revisionId, requestKey: crypto.randomUUID(), terms: { kind: "coupon" as const,
    discount: { kind: "percent" as const, basisPoints: COMBINED_DISCOUNT_BASIS_POINTS }, duration: { kind: "once" as const },
    productIds: [COMBINED_PRODUCT_ID], maxRedemptions: 10, redeemBy: now + DAY_MS } };
  const unknown = accepted(await resources.create(couponInput));
  expect(unknown).toMatchObject({ status: "unknown", firstAttemptAt: expect.any(Number) });
  const coupon = accepted(await resources.recover({ operationId: unknown.operationId }));
  expect(coupon).toMatchObject({ status: "ready", operationId: unknown.operationId, providerIdempotencyKey: unknown.providerIdempotencyKey, firstAttemptAt: unknown.firstAttemptAt });
  expect(accepted(await resources.create(couponInput)).operationId).toBe(coupon.operationId);
  const couponWrites = transport.requests.filter((request) => request.method === "POST" && request.path === "/v1/coupons");
  expect(couponWrites).toHaveLength(1);
  expect(couponWrites[0].key).toBe(coupon.providerIdempotencyKey);
  expect(new URLSearchParams(couponWrites[0].body).get("metadata[promotion_operation_id]")).toBe(coupon.operationId);
  expect((await resources.get({ operationId: coupon.operationId }))?.providerObjectId).toBe(coupon.providerObjectId);
  const code = accepted(await resources.create({ scope: transport.scope, revisionId, requestKey: crypto.randomUUID(),
    terms: { kind: "promotion_code", couponResourceId: coupon.operationId, code: "PB-COMBINED", customerId: null,
      firstTimeTransaction: false, minimumAmountMinor: null, minimumAmountCurrency: null, maxRedemptions: 10, expiresAt: now + DAY_MS } }));
  expect(code.status).toBe("ready");
  const bound = accepted(await campaigns.updateDraft({ campaignId: draft.campaignId, expectedVersion: draft.draftVersion, now,
    terms: { ...terms, rules: terms.rules.map((rule) => ({ ...rule, checkoutDiscount: { resourceOperationId: code.operationId, sessionGraceSeconds: 6 * 3600 } })) } }));
  accepted(await campaigns.publish({ campaignId: bound.campaignId, expectedVersion: bound.draftVersion, now }));
  const discountCampaign = accepted(await campaigns.setState({ campaignId: bound.campaignId, state: "active", now }));

  const [referrerUser] = await db.insert(userTable).values({ email: `${crypto.randomUUID()}@example.invalid`, emailVerified: true, emailVerifiedAt: new Date(now) }).returning();
  const referrerWorkspace = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: referrerUser.id });
  if (!referrerWorkspace) {
    throw new Error("combined_referrer_workspace_missing");
  }
  const referrer: PromotionActor = { userId: referrerUser.id, personalWorkspaceId: referrerWorkspace.id, verified: true, suspended: false };
  const referral = accepted(await createPromotionReferralsService({ repo: createD1PromotionReferralsRepo({ database: db.$client }), now: Date.now, newId: createRandomId }).getMyCode({ actor: referrer }));
  const account = await createRegistrationAccount({ email: `${crypto.randomUUID()}@example.invalid`, candidate: referral.code });
  // Stripe paid_at uses whole seconds; keep the enrolled exclusive deadline exactly representable.
  const verifiedAt = Math.floor(Date.now() / 1000) * 1000;
  await db.$client.batch([
    db.$client.prepare('UPDATE user SET "emailVerified" = 1, "emailVerifiedAt" = ? WHERE id = ?').bind(verifiedAt, account.id),
    ...createD1PromotionAccountRepo({ database: db.$client, now: Date.now, newId: () => crypto.randomUUID() }).prepareEmailVerified({ userId: account.id, admissionsEnabled: true }),
  ]);
  const onboarded = accepted(await createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db }), claims: createApplicationPromotionClaims(), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now }).processVerifiedAccount({ userId: account.id, now: verifiedAt }));
  expect(onboarded.pending).toBe(false);
  const [welcomeReward] = await db.select().from(promotionRewardTable).where(and(eq(promotionRewardTable.campaignId, welcomeCampaign.campaignId), eq(promotionRewardTable.targetUserId, account.id)));
  expect(welcomeReward).toBeDefined();
  expect(await createApplicationPromotionRewards({ database: env.D1_DB, now: () => verifiedAt }).fulfill({ rewardId: welcomeReward.rewardId })).toMatchObject({ status: "succeeded" });
  const [enrollment] = await db.select().from(promotionEnrollmentTable).where(and(eq(promotionEnrollmentTable.campaignId, rebateCampaign.campaignId), eq(promotionEnrollmentTable.userId, account.id)));
  const buyer: PromotionActor = { userId: account.id, personalWorkspaceId: onboarded.enrollments.find((item) => item.sourceKind === "onboarding")!.targetWorkspaceId, verified: true, suspended: false };
  await db.update(teamTable).set({ stripeCustomerId: transport.customerId }).where(eq(teamTable.id, buyer.personalWorkspaceId));
  const runtime = { ...createApplicationBillingRuntime({ database: env.D1_DB, now: verifiedAt }), registry: selectedRegistry,
    projection: createApplicationCommerceAnalytics().projection, bindings: [{ ...transport.scope,
      productRef, productId: COMBINED_PRODUCT_ID, priceId: COMBINED_PRICE_ID, verifiedPrice: selectedProduct.price }] };
  const input = { target: { workspaceId: buyer.personalWorkspaceId }, productRef, actorId: buyer.userId, quantity: 1,
    requestKey: crypto.randomUUID(), returnUrl: "https://app.example.invalid/billing", discount: { code: "PB-COMBINED", campaignId: discountCampaign.campaignId, ruleKey: "cash" }, runtime };
  await expect(startCheckout(input)).rejects.toThrow("Synthetic reply lost");
  const result = await startCheckout(input);
  await expect(startCheckout({ ...input, requestKey: crypto.randomUUID() })).rejects.toMatchObject({ code: "billing_product_not_for_sale", message: "discount_limit_reached" });
  expect(await db.select().from(billingPurchaseTable).where(eq(billingPurchaseTable.workspaceId, buyer.personalWorkspaceId))).toHaveLength(1);
  const paymentId = canonicalPaymentId({ scope: transport.scope, kind: "invoice", id: "in_pb_combined" });
  return { db, buyer, referrer, campaigns, rebateCampaign, discountCampaign, welcomeReward, enrollment,
    transport, paidAt, runtime, purchase: result.purchase, productRef, recipe, paymentId };
}

async function publish({ campaigns, terms, now }: { campaigns: ReturnType<typeof createPromotionCampaignsService>; terms: CampaignTerms; now: number }) {
  const draft = accepted(await campaigns.createDraft({ terms, now }));
  accepted(await campaigns.publish({ campaignId: draft.campaignId, expectedVersion: draft.draftVersion, now }));
  return accepted(await campaigns.setState({ campaignId: draft.campaignId, state: "active", now }));
}

async function completeHistory({ fixture, now = fixture.paidAt + 4000, restart = false }: {
  fixture: Awaited<ReturnType<typeof prepareCombined>>; now?: number; restart?: boolean;
}) {
  for (let attempt = 0; attempt < 4; attempt++) {
    const progress = await syncBuyerHistory({ buyerId: fixture.buyer.userId, runtime: { ...fixture.runtime, now }, restart: restart && attempt === 0, stripe: await getStripe(), scope: fixture.transport.scope });
    if (progress.status === "complete") {
      const [history] = await fixture.db.select().from(commercePaymentHistoryTable).where(eq(commercePaymentHistoryTable.buyerId, fixture.buyer.userId));
      expect(history).toMatchObject({ stage: "complete", customerIds: [fixture.transport.customerId] });
      return;
    }
    expect(progress.status).toBe("scanning");
  }
  throw new Error("combined_history_not_complete_after_bounded_scan");
}

async function receiptFor({ fixture, store, canonicalPaymentId: paymentId = fixture.paymentId }: {
  fixture: Awaited<ReturnType<typeof prepareCombined>>; store: ReturnType<typeof createPromotionReferralPaymentRepo>; canonicalPaymentId?: string;
}): Promise<ReferralPaymentReceipt> {
  const receipts = await store.listReceipts({ enrollmentId: fixture.enrollment.enrollmentId });
  const receipt = receipts.find((item) => item.canonicalPaymentId === paymentId);
  if (!receipt) {
    throw new Error(`combined_payment_receipt_missing:${paymentId}`);
  }
  return receipt;
}

async function assertSourceAssets({ sourceId, sourceKind = "promotion", expectedAvailable, expectedReversed }: {
  sourceId: string; sourceKind?: "promotion" | "purchase"; expectedAvailable?: number; expectedReversed: number;
}) {
  const db = getDB();
  const grants = await db.select().from(billingGrantTable).where(and(eq(billingGrantTable.sourceKind, sourceKind), eq(billingGrantTable.sourceId, sourceId)));
  expect(grants).toHaveLength(1);
  const grant = grants[0];
  const [source] = await db.select().from(billingSourceTable).where(eq(billingSourceTable.sourceRecordId, grant.sourceRecordId));
  expect(source).toMatchObject({ sourceKind, sourceId, workspaceId: grant.workspaceId });
  const fulfillments = await db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, sourceKind), eq(billingFulfillmentTable.sourceId, sourceId)));
  expect(fulfillments).toHaveLength(1);
  const fulfillment = fulfillments[0];
  expect(fulfillment).toMatchObject({ grantId: grant.grantId, workspaceId: grant.workspaceId });
  const [bucket] = await db.select().from(billingBucketTable).where(eq(billingBucketTable.grantId, grant.grantId));
  expect(bucket).toMatchObject({ workspaceId: grant.workspaceId, reversed: expectedReversed, held: 0, consumed: 0 });
  if (expectedAvailable !== undefined) {
    expect(bucket).toMatchObject({ available: expectedAvailable, expired: 0 });
  }
  expect([bucket.available, bucket.held, bucket.consumed, bucket.expired, bucket.reversed].every((amount) => Number.isSafeInteger(amount) && amount >= 0)).toBe(true);
  expect(bucket.available + bucket.held + bucket.consumed + bucket.expired + bucket.reversed).toBe(grant.amount);
  const entries = await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.bucketId, bucket.bucketId));
  expect(entries.length).toBeGreaterThan(0);
  expect(entries.every((entry) => entry.workspaceId === grant.workspaceId)).toBe(true);
  expect(bucket.available).toBe(entries.reduce((total, item) => total + item.availableDelta, 0));
  expect(bucket.reversed).toBe(entries.reduce((total, item) => total + item.reversedDelta, 0));
  expect(bucket.held).toBe(entries.reduce((total, item) => total + item.heldDelta, 0));
  expect(bucket.consumed).toBe(entries.reduce((total, item) => total + item.consumedDelta, 0));
  expect(bucket.expired).toBe(entries.reduce((total, item) => total + item.expiredDelta, 0));
  return { grant, source, fulfillment, bucket, entries };
}

function configureLegacyPriceFixtures() {
  for (const [key, priceId] of Object.entries(legacyPriceEnvironment)) {
    vi.stubEnv(key, priceId);
  }
}

function findLegacyPrices() {
  const priceIds = [
    ...PAID_PLAN_IDS.map((planId) => configuredPriceId(() => getPlanPriceId({ planId, interval: "month" }))),
    ...TEAM_ADDON_IDS.map((addonId) => configuredPriceId(() => getAddonPriceId({ addonId, interval: "month" }))),
  ].filter((priceId): priceId is string => priceId !== null);
  return [...new Set(priceIds)].flatMap((priceId) => {
    const product = resolveLegacyCheckoutProduct({ priceId: priceId, interval: "month", registry: registry, resolvePrice: resolveSubscriptionPriceId });
    return product?.kind === "subscription" && product.price.interval === "month"
      ? [{ product, price: { priceId, productId: `prod_pb_legacy_${product.id}_${product.revision}`, currency: product.price.currency } }]
      : [];
  });
}

function configuredPriceId(resolve: () => string): string | null {
  try {
    return resolve();
  } catch {
    return null;
  }
}

function sameProduct({ left, right }: { left: ProductDefinition; right: ProductDefinition }): boolean {
  return left.id === right.id && left.revision === right.revision;
}

function legacyPriceFixture(item: { price: LegacyPriceFixture }): LegacyPriceFixture {
  return item.price;
}

function nativeRecoveryCatalog() {
  const purchasedRecipe = registry.document.packages.find((entry) => entry.effects.length === 1 && entry.effects.every((effect) =>
    effect.kind === "credit_grant" && effect.eligibility === "paid_coverage" && effect.schedule.kind === "payment_once"
    && effect.expiry.kind === "never" && registry.getWallet(effect.wallet).scope.kind === "workspace"));
  if (!product || !purchasedRecipe) {
    return null;
  }
  // A distinct test product reuses the real recipe; published catalog definitions retain their original meaning.
  const nativeProduct: ProductDefinition = { ...product, id: `${product.id}-invoice-recovery-example`, revision: 1,
    packages: [{ id: purchasedRecipe.id, revision: purchasedRecipe.revision }], meters: [] };
  return { product: nativeProduct, purchasedRecipe, registry: createCatalogRegistry({ ...registry.document,
    products: [...registry.document.products, nativeProduct],
    sales: [...registry.document.sales, { id: nativeProduct.id, product: { id: nativeProduct.id, revision: nativeProduct.revision } }] }) };
}

function findCreditRecipe() {
  for (const entry of [...registry.document.packages].reverse()) {
    const [effect] = entry.effects;
    if (entry.effects.length === 1 && effect?.kind === "credit_grant" && effect.eligibility === "explicit_grant"
      && effect.schedule.kind === "payment_once" && effect.expiry.kind === "after_days"
      && registry.getWallet(effect.wallet).scope.kind === "workspace"
      && registry.getWallet(effect.wallet).unit.maximum >= Math.max(WELCOME_QUANTITY, REBATE_MAXIMUM_QUANTITY) * effect.amount) {
      return { packageRef: { id: entry.id, revision: entry.revision }, effect, expiryDays: effect.expiry.days };
    }
  }
  return null;
}

function paidEvent({ id, at, invoiceId = "in_pb_combined" }: { id: string; at: number; invoiceId?: string }): Stripe.Event {
  return { id, object: "event", type: "invoice.paid", created: Math.floor(at / 1000), livemode: false,
    data: { object: { id: invoiceId, object: "invoice" } } } as Stripe.Event;
}

function refundEvent({ id, at }: { id: string; at: number }): Stripe.Event {
  return { id, object: "event", type: "charge.refunded", created: Math.floor(at / 1000), livemode: false,
    data: { object: { id: "ch_pb_combined", object: "charge", payment_intent: "pi_pb_combined" } } } as Stripe.Event;
}

function accepted<Value>(result: { ok: true; value: Value } | { ok: false; error: { code: string } }): Value {
  if (!result.ok) {
    throw new Error(`combined_service_refused:${result.error.code}`);
  }
  return result.value;
}
