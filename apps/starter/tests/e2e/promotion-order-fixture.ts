/** @aiPurpose Prepare clearly synthetic persisted order facts for authorized browser rendering, without simulating provider settlement. */
import type { DefinitionRef, ProductDefinition } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { targetFields } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

/** @aiPurpose Seed two private-safe display fixtures: an expected order with distinct initial/renewal facts and an unrecorded order. @aiUsage This does not prove checkout, payment collection or trusted provider ingestion; those are integration-owned paths. */
export async function seedPromotionOrderFacts({ userId, workspaceId, product }: { userId: string; workspaceId: string; product: ProductDefinition }): Promise<SyntheticOrderFacts> {
  const suffix = crypto.randomUUID();
  const now = Date.now() - 10_000;
  const ref: DefinitionRef = { id: product.id, revision: product.revision };
  const gross = product.price.amountMinor;
  const discount = Math.floor(gross / 4);
  const total = gross - discount;
  const purchase: Purchase = {
    id: `synthetic-promotion-order-${suffix}`, target: { workspaceId }, productRef: ref,
    binding: { provider: "stripe", accountId: `synthetic-account-${suffix}`, mode: "test", productRef: ref,
      productId: `synthetic-product-${suffix}`, priceId: `synthetic-price-${suffix}`, verifiedPrice: product.price },
    quantity: 1, actorId: userId, requestKey: `synthetic-private-request-${suffix}`, createdAt: now, status: "paid",
    checkoutSessionId: `synthetic-private-session-${suffix}`, checkoutUrl: null, customerId: `synthetic-private-customer-${suffix}`,
    subscriptionId: `synthetic-private-subscription-${suffix}`, subscriptionItemId: null, cancelAt: null,
  };
  purchase.discountSnapshot = { ...purchase.binding, actorId: userId, campaignClaimLimit: 100, userClaimLimit: 1,
    campaignId: `synthetic-campaign-${suffix}`, campaignRevision: 1, ruleKey: "synthetic-order-rule", resourceId: `synthetic-resource-${suffix}`,
    couponId: `synthetic-private-coupon-${suffix}`, promotionCodeId: null, productRef: ref,
    productId: purchase.binding.productId, priceId: purchase.binding.priceId, interval: product.price.interval ?? null,
    quantity: 1, currency: product.price.currency, baseAmountMinor: gross, expectedDiscountMinor: discount, expectedTotalMinor: total,
    admittedAt: now, createBefore: now + 3_600_000 };
  const unrecordedPurchaseId = `${purchase.id}-unrecorded`;
  for (const order of [purchase, { ...purchase, id: unrecordedPurchaseId, discountSnapshot: null,
    requestKey: `${purchase.requestKey}-unrecorded`, checkoutSessionId: null, createdAt: now - 1 }]) {
    await insertOrderFixture({ table: "billing_purchase", row: {
      ...targetFields(order.target), id: order.id, actorId: userId, reason: "isolated_synthetic_browser_order_display", requestKey: order.requestKey,
      requestPayload: "{}", productId: product.id, productRevision: product.revision, bindingSnapshot: order.binding,
      discountSnapshot: order.discountSnapshot, quantity: 1, provider: "stripe", accountId: order.binding.accountId, providerMode: "test",
      status: "paid", checkoutSessionId: order.checkoutSessionId, checkoutUrl: null, customerId: order.customerId,
      subscriptionId: order.subscriptionId, subscriptionItemId: null, cancelAt: null, createdAt: order.createdAt, updatedAt: now,
    } });
  }
  const initial: TrustedPaymentSnapshot = {
    provider: "stripe", accountId: purchase.binding.accountId, mode: "test", paymentId: `synthetic-initial-${suffix}`,
    eventId: `synthetic-private-event-${suffix}`, eventCreatedAt: now, observedAt: now, source: "native_checkout", purchaseId: purchase.id,
    productRefs: [ref], target: purchase.target, buyerId: userId, customerId: purchase.customerId!, subscriptionId: purchase.subscriptionId,
    checkoutSessionId: purchase.checkoutSessionId, invoiceId: `synthetic-private-invoice-${suffix}`, paymentIntentIds: [], chargeIds: [],
    state: "paid", paidAt: now, currency: product.price.currency, grossMinor: gross, discountMinor: discount, taxMinor: 0,
    totalMinor: total, creditMinor: 0, cashPaidMinor: total, eligibleCashMinor: total, refundedMinor: 0, eligibleRefundedMinor: 0,
    refundAllocation: "none", disputed: false, disputeIds: [],
    lines: [{ lineId: `synthetic-private-line-${suffix}`, productId: purchase.binding.productId, priceId: purchase.binding.priceId,
      quantity: 1, grossMinor: gross, discountMinor: discount, taxMinor: 0, totalMinor: total }],
    discounts: [{ discountId: null, couponId: purchase.discountSnapshot.couponId, promotionCodeId: null, amountMinor: discount }],
    refunds: [], completeness: "complete", reviewReasons: [],
  };
  const renewal: TrustedPaymentSnapshot = { ...initial, paymentId: `synthetic-renewal-${suffix}`, eventId: `${initial.eventId}-renewal`,
    invoiceId: `${initial.invoiceId}-renewal`, checkoutSessionId: null, eventCreatedAt: now + 1, observedAt: now + 1, paidAt: now + 1,
    discountMinor: 0, totalMinor: gross, cashPaidMinor: gross, eligibleCashMinor: gross, discounts: [],
    lines: [{ ...initial.lines[0], discountMinor: 0, totalMinor: gross }],
  };
  for (const snapshot of [initial, renewal]) {
    await insertOrderFixture({ table: "commerce_payment_snapshot", row: {
      id: crypto.randomUUID(), provider: snapshot.provider, accountId: snapshot.accountId, providerMode: snapshot.mode,
      paymentId: snapshot.paymentId, eventId: snapshot.eventId, buyerId: userId, workspaceId,
      eventCreatedAt: snapshot.eventCreatedAt, observedAt: snapshot.observedAt, createdAt: now, snapshot,
    } });
  }
  return { purchaseId: purchase.id, unrecordedPurchaseId, initialPaymentId: initial.paymentId, renewalPaymentId: renewal.paymentId,
    currency: product.price.currency, grossMinor: gross, discountMinor: discount, initialTotalMinor: total,
    privateValues: [purchase.requestKey, purchase.customerId!, purchase.discountSnapshot.couponId, initial.eventId, initial.lines[0].lineId] };
}

async function insertOrderFixture({ table, row }: { table: "billing_purchase" | "commerce_payment_snapshot"; row: Record<string, unknown> }): Promise<void> {
  const columns = Object.keys(row).map((column) => `"${column}"`).join(",");
  const values = Object.values(row).map((value) => value === null || value === undefined ? "NULL" : typeof value === "number" ? String(value)
    : sqlStringLiteral(typeof value === "string" ? value : JSON.stringify(value))).join(",");
  await queryLocalD1({ sql: `INSERT INTO ${table} (${columns}) VALUES (${values})` });
}

interface SyntheticOrderFacts {
  purchaseId: string; unrecordedPurchaseId: string; initialPaymentId: string; renewalPaymentId: string;
  currency: string; grossMinor: number; discountMinor: number; initialTotalMinor: number; privateValues: string[];
}
