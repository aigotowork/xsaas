/** @aiPurpose Pay the exact native hosted test Checkout and distinguish browser submission from webhook and D1 fulfillment evidence. */
import { expect } from "vitest";
import type { Locator, Page } from "playwright";
import type Stripe from "stripe";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { SandboxResource } from "./promotion-sandbox-helpers";
import { clickHydratedLocator } from "./app-frame";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { openPromotionPath } from "./promotion-workflow-helpers";

const timeout = scaleE2ETimeout(90_000);
const hostedFieldTimeout = scaleE2ETimeout(25_000);
const publicStripeTestCard = "4242424242424242";

/** @aiPurpose Complete only the original cs_test_ browser session using Stripe's public test card. @aiUsage The caller has verified account/mode and records the unpaid Session before this step. No PaymentIntent or synthetic event is created separately. */
export async function completeSandboxCheckout({ page, email, fixture, purchaseId, checkoutSessionId, workspaceId, coupon, code, expectedDiscountMinor, onSubmitted, onObserved }: {
  page: Page; email: string; fixture: PromotionSandboxFixture; purchaseId: string; checkoutSessionId: string; workspaceId: string;
  coupon: SandboxResource; code: SandboxResource; expectedDiscountMinor: number; onSubmitted: () => Promise<void>;
  onObserved: (observation: SandboxPaymentObservation) => Promise<void>;
}) {
  if (new URL(page.url()).hostname !== "checkout.stripe.com" || !checkoutSessionId.startsWith("cs_test_")) {
    throw new Error("promotion_sandbox_original_hosted_session_required");
  }
  const number = await hostedCardNumber(page);
  await optionalHostedInput({ page, name: "email", value: email });
  await number.fill(publicStripeTestCard);
  await (await hostedInput({ page, name: "cardExpiry" })).fill(`12${String(new Date().getUTCFullYear() + 3).slice(-2)}`);
  await (await hostedInput({ page, name: "cardCvc" })).fill("123");
  await optionalHostedInput({ page, name: "billingName", value: "Promotion Sandbox Test" });
  for (const frame of page.frames()) {
    const country = frame.locator('select[name="billingCountry"]');
    if (await country.isVisible()) {
      await country.selectOption("US");
    }
  }
  await optionalHostedInput({ page, name: "billingPostalCode", value: "10001" });
  // This provider-owned test id avoids coupling the action to Stripe's currency/locale button text.
  await page.getByTestId("hosted-payment-submit-button").click();
  await onSubmitted();
  const statusSql = `SELECT status FROM billing_purchase WHERE id=${sqlStringLiteral(purchaseId)}`;
  await expect.poll(() => queryLocalD1({ sql: statusSql }), { timeout }).toBe("paid");
  const snapshotWhere = `json_extract(snapshot,'$.purchaseId')=${sqlStringLiteral(purchaseId)}
    AND json_extract(snapshot,'$.checkoutSessionId')=${sqlStringLiteral(checkoutSessionId)}
    AND json_extract(snapshot,'$.state')='paid'`;
  const snapshotSql = `SELECT snapshot FROM commerce_payment_snapshot WHERE ${snapshotWhere} ORDER BY observedAt DESC LIMIT 1`;
  await expect.poll(() => queryLocalD1({ sql: snapshotSql }), { timeout }).not.toBe("");
  const payment: TrustedPaymentSnapshot = JSON.parse(await queryLocalD1({ sql: snapshotSql }));
  const { session, intent, invoice, invoicePayments, providerActual } = await readHostedPayment({ fixture, checkoutSessionId });
  const observation: SandboxPaymentObservation = { hostedPaymentSubmitted: true, purchasePaid: true,
    eventId: payment.eventId, paymentId: payment.paymentId, checkoutSessionId, purchaseId,
    providerPaymentStatus: session.payment_status, paymentIntentId: intent?.id ?? null,
    invoiceId: invoice?.id ?? null, subscriptionId: typeof session.subscription === "string" ? session.subscription : session.subscription?.id ?? null,
    nativeActual: { currency: payment.currency, grossMinor: payment.grossMinor, discountMinor: payment.discountMinor,
      taxMinor: payment.taxMinor, totalMinor: payment.totalMinor, cashPaidMinor: payment.cashPaidMinor }, providerActual,
    quoteComparison: { expectedDiscountMinor, actualDiscountMinor: providerActual.discountMinor,
      deltaMinor: providerActual.discountMinor === null ? null : providerActual.discountMinor - expectedDiscountMinor,
      matches: providerActual.discountMinor === expectedDiscountMinor } };
  await onObserved(observation);
  expect(session).toMatchObject({ id: checkoutSessionId, livemode: false, client_reference_id: purchaseId, payment_status: "paid" });
  expect(intent).toMatchObject({ livemode: false, status: "succeeded" });
  if (fixture.product.kind === "subscription") {
    expect(session.mode).toBe("subscription");
    expect(invoice).toMatchObject({ livemode: false, status: "paid", currency: fixture.product.currency, total: session.amount_total });
    expect(invoicePayments?.has_more).toBe(false);
    expect(invoicePayments?.data).toHaveLength(1);
    expect(invoice?.amount_paid).toBe(providerActual.cashPaidMinor);
  } else {
    expect(session.mode).toBe("payment");
  }
  // The native monetary contract uses uppercase currency; retain both raw values in the receipt.
  expect(observation.nativeActual).toEqual({ ...providerActual, currency: providerActual.currency?.toUpperCase() ?? null });
  expect(payment).toMatchObject({ accountId: fixture.accountId, mode: "test", purchaseId, checkoutSessionId, state: "paid",
    currency: fixture.product.currency.toUpperCase(), grossMinor: fixture.product.amountMinor, refundedMinor: 0 });
  expect(payment.eventId).toMatch(/^evt_/);
  expect(payment.cashPaidMinor).toBeGreaterThan(0);
  expect(payment.discounts).toEqual(expect.arrayContaining([expect.objectContaining({ couponId: coupon.providerObjectId, promotionCodeId: code.providerObjectId })]));
  const processedSql = `SELECT COUNT(*) FROM billing_payment_fact WHERE purchaseId=${sqlStringLiteral(purchaseId)}
    AND providerMode='test' AND accountId=${sqlStringLiteral(fixture.accountId)} AND status='paid' AND processedAt IS NOT NULL`;
  await expect.poll(async () => Number(await queryLocalD1({ sql: processedSql })), { timeout }).toBeGreaterThan(0);
  const registry = getCatalogRegistry();
  const product = registry.getProduct({ id: fixture.product.id, revision: fixture.product.revision });
  const effects = product.packages.flatMap((ref) => registry.getPackage(ref).effects)
    .filter((effect) => effect.kind === "credit_grant" && effect.eligibility === "paid_coverage" && effect.schedule.kind === "payment_once");
  if (effects.length !== 1 || effects[0]?.kind !== "credit_grant") {
    throw new Error("promotion_sandbox_single_credit_fixture_required");
  }
  const amount = effects[0].amount;
  const assetSql = `SELECT json_group_array(json_object('fulfillmentId',f.id,'fulfillmentState',f.status,
    'grantId',g.grantId,'sourceRecordId',s.sourceRecordId,'sourceKind',g.sourceKind,'sourceId',g.sourceId,
    'storedSourceId',s.sourceId,'workspaceId',b.workspaceId,'amount',g.amount,'bucketId',b.bucketId,
    'available',b.available,'held',b.held,'consumed',b.consumed,'expired',b.expired,'reversed',b.reversed,
    'ledgerAvailable',(SELECT SUM(availableDelta) FROM billing_ledger WHERE bucketId=b.bucketId),
    'unlinkedEvents',(SELECT COUNT(*) FROM billing_ledger l LEFT JOIN billing_event e ON e.eventId=l.eventId
      WHERE l.bucketId=b.bucketId AND (e.eventId IS NULL OR e.workspaceId<>b.workspaceId))))
    FROM billing_fulfillment f JOIN billing_grant g ON g.grantId=f.grantId
    JOIN billing_source s ON s.sourceRecordId=g.sourceRecordId JOIN billing_bucket b ON b.grantId=g.grantId
    WHERE f.sourceKind='purchase' AND f.sourceId=${sqlStringLiteral(purchaseId)}`;
  await expect.poll(async () => {
    const rows: SandboxPurchaseAsset[] = JSON.parse(await queryLocalD1({ sql: assetSql }));
    return rows.length === 1 && rows[0]?.fulfillmentState === "succeeded";
  }, { timeout }).toBe(true);
  const assets: SandboxPurchaseAsset[] = JSON.parse(await queryLocalD1({ sql: assetSql }));
  expect(assets).toHaveLength(1);
  expect(assets[0]).toMatchObject({ fulfillmentState: "succeeded", sourceKind: "purchase", sourceId: purchaseId,
    storedSourceId: purchaseId, workspaceId, amount, available: amount, held: 0, consumed: 0, expired: 0, reversed: 0,
    ledgerAvailable: amount, unlinkedEvents: 0 });
  await openPromotionPath({ page, pathname: "/dashboard/billing/history" });
  const billingCopy = DEFAULT_MESSAGES.Client.BillingPlatform;
  await page.getByText(`${billingCopy.available}: ${amount} · ${billingCopy.reserved}: 0 · ${billingCopy.consumed}: 0`, { exact: true }).waitFor({ state: "visible", timeout });
  const order = page.locator("details").filter({ has: page.getByText(`${fixture.product.id}@${fixture.product.revision} · ${purchaseId}`, { exact: true }) });
  await clickHydratedLocator(order.locator("summary"));
  const actual = order.getByRole("heading", { level: 4, name: payment.paymentId, exact: true }).locator("..").locator("..");
  const orderCopy = DEFAULT_MESSAGES.Client.Promotion.Customer.orders;
  const formatter = new Intl.NumberFormat(DEFAULT_LOCALE, { style: "currency", currency: fixture.product.currency });
  const divisor = 10 ** (formatter.resolvedOptions().maximumFractionDigits ?? 0);
  for (const [label, minor] of [[orderCopy.discount, payment.discountMinor], [orderCopy.cash, payment.cashPaidMinor]] as const) {
    if (minor === null) {
      throw new Error("promotion_sandbox_paid_amount_unknown");
    }
    await actual.getByText(label, { exact: true }).locator("..").getByText(formatter.format(minor / divisor), { exact: true }).waitFor({ state: "visible", timeout });
  }
  expect(await page.locator("body").innerText()).not.toContain(code.providerIdempotencyKey);
  return { ...observation, processedPaymentFact: true,
    customerAssetsAndActualAmountsDisplayed: true,
    actual: { currency: payment.currency, grossMinor: payment.grossMinor, discountMinor: payment.discountMinor,
      taxMinor: payment.taxMinor, totalMinor: payment.totalMinor, cashPaidMinor: payment.cashPaidMinor }, assets };
}

async function readHostedPayment({ fixture, checkoutSessionId }: { fixture: PromotionSandboxFixture; checkoutSessionId: string }) {
  const { createStripeSandboxClient } = await import("@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs");
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const session = await stripe.checkout.sessions.retrieve(checkoutSessionId, { expand: ["payment_intent"] });
  let intent = typeof session.payment_intent === "object" ? session.payment_intent : null;
  const invoiceId = typeof session.invoice === "string" ? session.invoice : session.invoice?.id;
  const [invoice, invoicePayments]: [Stripe.Invoice | null, Stripe.ApiList<Stripe.InvoicePayment> | null] = fixture.product.kind === "subscription" && invoiceId ? await Promise.all([
    stripe.invoices.retrieve(invoiceId), stripe.invoicePayments.list({ invoice: invoiceId, status: "paid", limit: 2 }),
  ]) : [null, null];
  if (fixture.product.kind === "subscription") {
    const paid = invoicePayments?.has_more === false && invoicePayments.data.length === 1 ? invoicePayments.data[0] : null;
    const reference = paid?.payment.type === "payment_intent" ? paid.payment.payment_intent : null;
    intent = typeof reference === "string" ? await stripe.paymentIntents.retrieve(reference) : reference ?? null;
  }
  return { session, intent, invoice, invoicePayments, providerActual: { currency: session.currency, grossMinor: session.amount_subtotal,
    discountMinor: session.total_details?.amount_discount ?? null, taxMinor: session.total_details?.amount_tax ?? null,
    totalMinor: session.amount_total, cashPaidMinor: intent?.amount_received ?? null } };
}

async function hostedCardNumber(page: Page) {
  let field: Locator | undefined;
  await expect.poll(async () => {
    for (const frame of page.frames()) {
      const candidate = frame.locator('input[name="cardNumber"]');
      if (await candidate.isVisible()) {
        field = candidate;
        return true;
      }
    }
    return false;
  }, { timeout: hostedFieldTimeout }).toBe(true);
  if (!field) {
    throw new Error("promotion_sandbox_hosted_card_field_missing");
  }
  return field;
}

async function hostedInput({ page, name }: { page: Page; name: string }) {
  for (const frame of page.frames()) {
    const field = frame.locator(`input[name="${name}"]`);
    if (await field.isVisible()) {
      return field;
    }
  }
  throw new Error(`promotion_sandbox_hosted_field_missing:${name}`);
}

async function optionalHostedInput({ page, name, value }: { page: Page; name: string; value: string }) {
  for (const frame of page.frames()) {
    const field = frame.locator(`input[name="${name}"]`);
    if (await field.isVisible()) {
      await field.fill(value);
      return;
    }
  }
}

interface SandboxPurchaseAsset {
  fulfillmentId: string; fulfillmentState: string; grantId: string; sourceRecordId: string;
  sourceKind: string; sourceId: string; storedSourceId: string; workspaceId: string; bucketId: string;
  amount: number; available: number; held: number; consumed: number; expired: number; reversed: number;
  ledgerAvailable: number; unlinkedEvents: number;
}

export interface SandboxPaymentObservation {
  hostedPaymentSubmitted: true; purchasePaid: true; eventId: string; paymentId: string;
  checkoutSessionId: string; purchaseId: string; providerPaymentStatus: string; paymentIntentId: string | null;
  invoiceId: string | null; subscriptionId: string | null;
  nativeActual: SandboxObservedAmounts; providerActual: SandboxObservedAmounts;
  quoteComparison: { expectedDiscountMinor: number; actualDiscountMinor: number | null; deltaMinor: number | null; matches: boolean };
}
interface SandboxObservedAmounts {
  currency: string | null; grossMinor: number | null; discountMinor: number | null;
  taxMinor: number | null; totalMinor: number | null; cashPaidMinor: number | null;
}
