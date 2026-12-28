/** @aiPurpose Exercise opt-in real Stripe test-resource creation and native Checkout through actual staff/customer controls. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { afterEach, expect, test } from "vitest";
import { chromium, type Browser } from "playwright";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { submitSandboxCheckout } from "./promotion-sandbox-submit";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { createPromotionBrowserActor, endPromotionViaUi, fillPromotionField, openPromotionPath, type BrowserPromotionCampaign, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import { activateSandboxCampaign, createSandboxCampaign, readSandboxResource, sandboxResourceAction, storeSandboxResource, type SandboxResource } from "./promotion-sandbox-helpers";
import { loadPromotionSandboxFixture, type PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import { completeSandboxCheckout, type SandboxPaymentObservation } from "./promotion-sandbox-checkout";
import { createSandboxReferralJourney, collectSandboxReferralCheckpoint, refundSandboxReferralPayment, assertOriginalDelivery, endSandboxReferralJourney, type SandboxReferralJourney, type SandboxReferralSetup } from "./promotion-sandbox-referral";
import { runSandboxLimitsJourney } from "./promotion-sandbox-limits";
import { renewOriginalSandboxSubscription } from "./promotion-sandbox-renewal";
import { loadSandboxRenewalFixture } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/integration/lifecycle.mjs";
import type { ReferralSandboxEvidence } from "@xsaas/tooling/promotion/stripe-sandbox/referral-payments/evidence.ts";

const timeout = scaleE2ETimeout(30_000);
const optedIn = process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN === "1";
const customerCopy = DEFAULT_MESSAGES.Client.Promotion.Customer;
let browser: Browser | undefined;
let operator: PromotionBrowserActor | undefined;
let campaign: BrowserPromotionCampaign | undefined;
let receipt: BrowserSandboxReceipt | undefined;
let fixture: PromotionSandboxFixture | undefined;
let pageErrors: string[] = [];
let referralSetup: SandboxReferralSetup | undefined;
let referralJourney: SandboxReferralJourney | undefined;
let referralWaiting: ReferralSandboxEvidence | undefined;

afterEach(async () => {
  const cleanupErrors: unknown[] = [];
  try {
    const revisionId = campaign ? checkoutDiscountRevisionId({ campaignId: campaign.campaignId, revision: 1, ruleKey: campaign.ruleKey }) : null;
    const operationIds: string[] = revisionId ? JSON.parse(await queryLocalD1({ sql: `SELECT json_group_array(operationId) FROM
      (SELECT operationId FROM promotion_discount_resource WHERE revisionId=${sqlStringLiteral(revisionId)} ORDER BY kind DESC)` })) : [];
    for (const operationId of operationIds) {
      if (operator) {
        try {
          await sandboxResourceAction({ page: operator.page, operationId, action: "disable" });
        } catch (error) {
          cleanupErrors.push(error);
        }
      }
    }
    if (operator && campaign) {
      try {
        await endPromotionViaUi({ page: operator.page, campaign });
      } catch (error) {
        cleanupErrors.push(error);
      }
    }
    if (referralSetup) {
      await endSandboxReferralJourney({ journey: referralSetup }).catch((error: unknown) => cleanupErrors.push(error));
    }
    if (receipt) {
      if (process.env.PROMOTION_STRIPE_SANDBOX_LIMITS === "1") {
        receipt.resources = await Promise.all(receipt.resources.map((resource) => readSandboxResource({ operationId: resource.operationId })));
      } else {
        receipt.resources = [];
        for (const operationId of operationIds) {
          receipt.resources.push(await readSandboxResource({ operationId }));
        }
      }
      if (process.env.PROMOTION_STRIPE_SANDBOX_LIMITS !== "1" || cleanupErrors.length > 0) {
        receipt.cleanup = cleanupErrors.length === 0 ? "owned_cleanup_complete" : "incomplete";
      }
      await saveReceipt();
    }
    if (pageErrors.length > 0) {
      cleanupErrors.push(new Error(`promotion_sandbox_page_errors: ${pageErrors.join("\n")}`));
    }
  } finally {
    await browser?.close();
    browser = undefined;
    operator = undefined;
    campaign = undefined;
    receipt = undefined;
    fixture = undefined;
    pageErrors = [];
    referralSetup = undefined;
    referralJourney = undefined;
    referralWaiting = undefined;
  }
  if (cleanupErrors.length > 0) {
    throw new AggregateError(cleanupErrors, "promotion_sandbox_cleanup_or_page_errors");
  }
});

test.skipIf(!optedIn)("PB-DISCOUNT-SANDBOX-01: admin Coupon/Code and native one-time or subscription Checkout retain original payment and recovery identities", async () => {
  fixture = await loadPromotionSandboxFixture();
  receipt = { runId: fixture.runId, accountId: fixture.accountId, mode: "test", apiVersion: fixture.apiVersion,
    stage: "validated_input", product: fixture.product, resources: [], cleanup: "pending", paymentEvidence: "not_collected" };
  await saveReceipt();
  browser = await chromium.launch({ headless: true });
  operator = await createPromotionBrowserActor({ browser, role: "admin" });
  if (process.env.PROMOTION_STRIPE_SANDBOX_LIMITS === "1") {
    await runSandboxLimitsJourney({ browser, operator, fixture, onPrimary: async (primary) => {
      if (!receipt) {
        throw new Error("sandbox_limits_primary_receipt_required");
      }
      receipt.campaign = primary.campaign;
      receipt.resources = primary.resources;
      receipt.purchase = primary.purchase;
      receipt.payment = primary.payment;
      receipt.stage = primary.payment ? "p4_primary_paid" : "p4_primary_session_created";
      if (primary.cleanup) {
        receipt.cleanup = primary.cleanup === "complete" ? "owned_cleanup_complete" : "incomplete";
      }
      await saveReceipt();
    } });
    return;
  }
  if (process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1") {
    referralJourney = await createSandboxReferralJourney({ browser, operator, fixture,
      onOwned: (setup) => { referralSetup = setup; },
      onCampaign: async (campaignId) => {
        if (receipt) {
          receipt.referralCampaignId = campaignId;
          await saveReceipt();
        }
      } });
    referralJourney.referrer.page.on("pageerror", (error) => pageErrors.push(error.message));
  }
  const buyer = referralJourney?.buyer ?? await createPromotionBrowserActor({ browser });
  for (const actor of [operator, buyer]) {
    actor.page.on("pageerror", (error) => pageErrors.push(error.message));
  }
  campaign = await createSandboxCampaign({ page: operator.page, fixture, onPersisted: (saved) => { campaign = saved; } });
  receipt.campaign = campaign;
  await saveReceipt();

  const prepared = await storeSandboxResource({ page: operator.page, campaign, fixture });
  receipt.resources.push(prepared);
  receipt.stage = "coupon_prepared";
  await saveReceipt();
  expect(prepared).toMatchObject({ status: "prepared", providerObjectId: null, accountId: fixture.accountId, mode: "test" });
  const coupon = await sandboxResourceAction({ page: operator.page, operationId: prepared.operationId, action: "createPrepared" });
  expect(coupon).toMatchObject({ status: "ready", desiredState: "enabled", requestKey: prepared.requestKey,
    providerIdempotencyKey: prepared.providerIdempotencyKey, operationId: prepared.operationId });
  expect(coupon.providerObjectId).toBeTruthy();
  receipt.resources[0] = coupon;
  receipt.stage = "coupon_created";
  await saveReceipt();

  const code = await storeSandboxResource({ page: operator.page, campaign, fixture, coupon });
  receipt.resources.push(code);
  receipt.stage = "promotion_code_created";
  await saveReceipt();
  expect(code).toMatchObject({ status: "ready", desiredState: "enabled", accountId: fixture.accountId, mode: "test" });
  expect(code.code).toBeTruthy();
  for (const action of ["sync", "recover"] as const) {
    const original = await sandboxResourceAction({ page: operator.page, operationId: code.operationId, action });
    expect(original).toMatchObject({ operationId: code.operationId, providerObjectId: code.providerObjectId,
      requestKey: code.requestKey, providerIdempotencyKey: code.providerIdempotencyKey, status: "ready" });
  }
  await activateSandboxCampaign({ page: operator.page, campaign, resource: code });
  receipt.stage = "published_active_after_pause_resume";
  await saveReceipt();

  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" });
  const billingT = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.BillingPlatform" });
  const purchaseButton = buyer.page.getByRole("button", { name: billingT("purchase", { name: fixture.product.name }), exact: true });
  const checkoutForm = buyer.page.locator("form").filter({ has: purchaseButton });
  await fillPromotionField({ scope: checkoutForm, label: customerCopy.discountCode, value: code.code ?? "" });
  const checkoutDeadline = Date.now() + timeout;
  const command = await submitSandboxCheckout({ page: buyer.page, button: purchaseButton, workspaceId: buyer.workspaceId,
    productRef: fixture.product, deadline: checkoutDeadline, expected: "checkout" });
  const sql = `SELECT json_group_array(json_object('purchaseId',id,'requestKey',requestKey,'checkoutSessionId',checkoutSessionId,
    'discount',json(discountSnapshot))) FROM billing_purchase WHERE actorId=${sqlStringLiteral(buyer.userId)}
    AND workspaceId=${sqlStringLiteral(buyer.workspaceId)}`;
  const purchases: BrowserSandboxPurchase[] = JSON.parse(await queryLocalD1({ sql }));
  expect(purchases).toHaveLength(1);
  const purchase = purchases[0];
  expect(purchase.requestKey).toBe(command.requestKey);
  receipt.purchase = purchase;
  receipt.stage = "native_checkout_session_created";
  await saveReceipt();
  await buyer.page.waitForURL((url) => url.hostname === "checkout.stripe.com", {
    timeout: Math.max(checkoutDeadline - Date.now(), 1), waitUntil: "domcontentloaded",
  });
  expect(purchase.checkoutSessionId).toMatch(/^cs_test_/);
  expect(purchase.discount).toMatchObject({ campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: campaign.ruleKey,
    resourceId: code.operationId, promotionCodeId: code.providerObjectId, couponId: coupon.providerObjectId,
    productId: fixture.product.productId, priceId: fixture.product.priceId, currency: fixture.product.currency,
    baseAmountMinor: fixture.product.amountMinor });
  expect(purchase.discount.expectedDiscountMinor).toBeGreaterThan(0);
  expect(purchase.discount.expectedTotalMinor + purchase.discount.expectedDiscountMinor).toBe(purchase.discount.baseAmountMinor);
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_checkout_admission
    WHERE providerObjectId=${sqlStringLiteral(purchase.checkoutSessionId)}
    AND json_extract(checkoutContext,'$.actorId')=${sqlStringLiteral(buyer.userId)}
    AND json_extract(snapshot,'$.campaignId')=${sqlStringLiteral(campaign.campaignId)}
    AND requestKey=${sqlStringLiteral(`native:${command.requestKey}`)}` })).toBe("1");
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" });
  const replayDeadline = Date.now() + timeout;
  await submitSandboxCheckout({ page: buyer.page,
    button: buyer.page.getByRole("button", { name: customerCopy.checkoutRetry, exact: true }),
    workspaceId: buyer.workspaceId, productRef: fixture.product, deadline: replayDeadline,
    expected: "checkout", originalRequestKey: purchase.requestKey });
  await buyer.page.waitForURL((url) => url.hostname === "checkout.stripe.com", {
    timeout: Math.max(replayDeadline - Date.now(), 1), waitUntil: "domcontentloaded",
  });
  expect(JSON.parse(await queryLocalD1({ sql }))).toEqual([purchase]);
  receipt.payment = await completeSandboxCheckout({ page: buyer.page, email: buyer.email, fixture,
    purchaseId: purchase.purchaseId, checkoutSessionId: purchase.checkoutSessionId, workspaceId: buyer.workspaceId,
    coupon, code, expectedDiscountMinor: purchase.discount.expectedDiscountMinor, onSubmitted: async () => {
      if (receipt) {
        receipt.stage = "hosted_payment_submitted_waiting_for_webhook";
        await saveReceipt();
      }
    }, onObserved: async (observation) => {
      if (receipt) {
        receipt.paymentObservation = observation;
        receipt.stage = "provider_and_native_amounts_observed";
        await saveReceipt();
      }
    } });
  receipt.stage = "purchase_paid_snapshot_and_assets_confirmed";
  await saveReceipt();
  if (referralJourney) {
    referralWaiting = await collectSandboxReferralCheckpoint({ journey: referralJourney, fixture, payment: receipt.payment, stage: "waiting" });
  }

  const disabled = await sandboxResourceAction({ page: operator.page, operationId: code.operationId, action: "disable" });
  expect(disabled).toMatchObject({ desiredState: "disabled", status: "disabled", operationId: code.operationId,
    providerObjectId: code.providerObjectId, providerIdempotencyKey: code.providerIdempotencyKey });
  const disabledRetry = await sandboxResourceAction({ page: operator.page, operationId: code.operationId, action: "recover" });
  expect(disabledRetry).toMatchObject({ desiredState: "disabled", status: "disabled", providerObjectId: code.providerObjectId });
  const freshBuyer = await createPromotionBrowserActor({ browser });
  freshBuyer.page.on("pageerror", (error) => pageErrors.push(error.message));
  await openPromotionPath({ page: freshBuyer.page, pathname: "/dashboard/billing/history" });
  const freshButton = freshBuyer.page.getByRole("button", { name: billingT("purchase", { name: fixture.product.name }), exact: true });
  await fillPromotionField({ scope: freshBuyer.page.locator("form").filter({ has: freshButton }), label: customerCopy.discountCode, value: code.code ?? "" });
  await submitSandboxCheckout({ page: freshBuyer.page, button: freshButton, workspaceId: freshBuyer.workspaceId,
    productRef: fixture.product, deadline: Date.now() + timeout, expected: "unconfirmed" });
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM billing_purchase WHERE actorId=${sqlStringLiteral(freshBuyer.userId)}` })).toBe("0");
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" });
  await submitSandboxCheckout({ page: buyer.page,
    button: buyer.page.getByRole("button", { name: customerCopy.checkoutRetry, exact: true }),
    workspaceId: buyer.workspaceId, productRef: fixture.product, deadline: Date.now() + timeout,
    expected: "paid", originalRequestKey: purchase.requestKey });
  expect(new URL(buyer.page.url()).hostname).not.toBe("checkout.stripe.com");
  expect(JSON.parse(await queryLocalD1({ sql }))).toEqual([purchase]);
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM billing_purchase WHERE actorId=${sqlStringLiteral(buyer.userId)}` })).toBe("1");
  expect(await queryLocalD1({ sql: `SELECT COUNT(*) FROM promotion_checkout_admission
    WHERE providerObjectId=${sqlStringLiteral(purchase.checkoutSessionId)}` })).toBe("1");
  expect((await readSandboxResource({ operationId: coupon.operationId })).providerObjectId).toBe(coupon.providerObjectId);
  receipt.stage = "original_checkout_replayed_after_disable";
  await saveReceipt();
  expect(receipt.payment.providerActual.discountMinor, "Local quote and independently observed Stripe discount differ; see payment receipt").toBe(purchase.discount.expectedDiscountMinor);
  if (referralJourney) {
    if (!referralWaiting) {
      throw new Error("sandbox_referral_original_waiting_checkpoint_required");
    }
    const credited = await collectSandboxReferralCheckpoint({ journey: referralJourney, fixture, payment: receipt.payment, stage: "credited", prior: referralWaiting });
    if (process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL === "1") {
      const installation = await loadSandboxRenewalFixture({ projectRoot: process.cwd(),
        authorityPath: process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL_AUTHORITY ?? "",
        runId: fixture.runId, accountId: fixture.accountId });
      const originalFixture = fixture;
      const renewed = await renewOriginalSandboxSubscription({ fixture, journey: referralJourney, payment: receipt.payment,
        authority: installation.authority, runStartedAtSeconds: installation.runStartedAtSeconds,
        verifyOriginalDelivery: (eventId) => assertOriginalDelivery({ fixture: originalFixture, eventId }) });
      if (process.env.PROMOTION_STRIPE_SANDBOX_INVOICE_RECOVERY) {
        expect(renewed.recovery).toBeDefined();
        receipt.stage = "original_third_invoice_recovery_provider_and_native_service_confirmed";
      } else {
        receipt.stage = "original_monthly_renewal_provider_and_native_service_confirmed";
      }
    } else {
      const partial = await refundSandboxReferralPayment({ journey: referralJourney, fixture, payment: receipt.payment,
        stage: "partial", prior: credited });
      await refundSandboxReferralPayment({ journey: referralJourney, fixture, payment: receipt.payment,
        stage: "full", prior: partial.evidence, partial: partial.refund });
      receipt.stage = "referral_original_source_fully_reversed";
    }
    await saveReceipt();
  }
}, scaleE2ETimeout(process.env.PROMOTION_STRIPE_SANDBOX_LIMITS === "1" ? 1_200_000 : process.env.PROMOTION_STRIPE_SANDBOX_REFERRAL === "1" ? 900_000 : 360_000));

async function saveReceipt() {
  const path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT;
  if (!path || !receipt) {
    throw new Error("promotion_sandbox_receipt_required");
  }
  await mkdir(dirname(path), { recursive: true });
  await writeFile(`${path}.progress.json`, `${JSON.stringify(receipt, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  if (receipt.paymentObservation || receipt.payment) {
    await writeFile(`${path}.payment.json`, `${JSON.stringify({ runId: receipt.runId, accountId: receipt.accountId,
      mode: receipt.mode, ...receipt.paymentObservation, ...receipt.payment }, null, 2)}\n`, { encoding: "utf8", mode: 0o600 });
  }
  if (receipt.campaign && receipt.purchase) {
    const { writeBrowserReceipt } = await import("@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs");
    const { name: __name, ...product } = receipt.product;
    await writeBrowserReceipt({ path, value: {
      schemaVersion: 1, runId: receipt.runId, accountId: receipt.accountId, mode: receipt.mode, apiVersion: receipt.apiVersion,
      product, campaign: { campaignId: receipt.campaign.campaignId, revision: 1, ruleKey: receipt.campaign.ruleKey },
      resources: receipt.resources.map((resource) => ({ kind: resource.kind, operationId: resource.operationId,
        requestKey: resource.requestKey, providerIdempotencyKey: resource.providerIdempotencyKey,
        providerObjectId: resource.providerObjectId, parentOperationId: resource.parentOperationId })),
      purchase: { purchaseId: receipt.purchase.purchaseId, requestKey: receipt.purchase.requestKey,
        checkoutSessionId: receipt.purchase.checkoutSessionId, providerIdempotencyKey: null,
        discount: { resourceOperationId: receipt.purchase.discount.resourceId, couponId: receipt.purchase.discount.couponId,
          promotionCodeId: receipt.purchase.discount.promotionCodeId } },
      stage: "checkout_created", paymentEvidence: "not_collected",
    } });
  }
}

interface BrowserSandboxPurchase {
  purchaseId: string; requestKey: string; checkoutSessionId: string;
  discount: { baseAmountMinor: number; expectedDiscountMinor: number; expectedTotalMinor: number;
    resourceId: string; couponId: string; promotionCodeId: string | null };
}
interface BrowserSandboxReceipt {
  runId: string; accountId: string; mode: "test"; apiVersion: string; stage: string;
  product: PromotionSandboxFixture["product"]; campaign?: BrowserPromotionCampaign; referralCampaignId?: string;
  resources: SandboxResource[]; purchase?: BrowserSandboxPurchase;
  payment?: Awaited<ReturnType<typeof completeSandboxCheckout>>;
  paymentObservation?: SandboxPaymentObservation;
  cleanup: "pending" | "owned_cleanup_complete" | "incomplete"; paymentEvidence: "not_collected";
}
