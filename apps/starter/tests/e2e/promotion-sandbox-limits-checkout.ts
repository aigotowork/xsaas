/** @aiPurpose Keep P4 fresh refusals and original browser-session replay tied to native durable receipts. */
import { expect } from "vitest";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { submitSandboxCheckout } from "./promotion-sandbox-submit";
import { DEFAULT_MESSAGES } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { fillPromotionField, openPromotionPath, type PromotionBrowserActor } from "./promotion-workflow-helpers";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { SandboxResource } from "./promotion-sandbox-helpers";

const timeout = scaleE2ETimeout(30_000);
const copy = DEFAULT_MESSAGES.Client.Promotion.Customer;

export async function startSandboxLimitsCheckout({ buyer, fixture, code, onCreated }: {
  buyer: PromotionBrowserActor; fixture: PromotionSandboxFixture; code: SandboxResource;
  onCreated: (purchase: SandboxLimitsPurchase) => Promise<void>;
}): Promise<SandboxLimitsPurchase> {
  const button = await openCodeForm({ buyer, fixture, code });
  const deadline = Date.now() + timeout;
  const command = await submitSandboxCheckout({ page: buyer.page, button, workspaceId: buyer.workspaceId,
    productRef: fixture.product, deadline, expected: "checkout" });
  const rows: SandboxLimitsPurchase[] = JSON.parse(await queryLocalD1({ sql: purchaseQuery(buyer) }));
  expect(rows).toHaveLength(1);
  const purchase = rows[0];
  expect(purchase.requestKey).toBe(command.requestKey);
  expect(JSON.parse(await originalAdmission(purchase))).toMatchObject([{ requestKey: `native:${command.requestKey}` }]);
  await onCreated(purchase);
  expect(purchase.checkoutSessionId).toMatch(/^cs_test_/);
  expect(purchase.discount).toMatchObject({ resourceId: code.operationId, promotionCodeId: code.providerObjectId,
    productId: fixture.product.productId, priceId: fixture.product.priceId, currency: fixture.product.currency,
    baseAmountMinor: fixture.product.amountMinor });
  expect(purchase.discount.expectedDiscountMinor).toBe(63);
  expect(purchase.discount.expectedTotalMinor).toBe(437);
  await buyer.page.waitForURL((url) => url.hostname === "checkout.stripe.com", {
    timeout: Math.max(deadline - Date.now(), 1), waitUntil: "domcontentloaded",
  });
  return purchase;
}

export async function refuseFreshSandboxLimitsCheckout({ buyer, fixture, code }: {
  buyer: PromotionBrowserActor; fixture: PromotionSandboxFixture; code: SandboxResource;
}) {
  expect(await queryLocalD1({ sql: purchaseQuery(buyer) })).toBe("[]");
  const button = await openCodeForm({ buyer, fixture, code });
  await submitSandboxCheckout({ page: buyer.page, button, workspaceId: buyer.workspaceId,
    productRef: fixture.product, deadline: Date.now() + timeout, expected: "unconfirmed" });
  expect(new URL(buyer.page.url()).hostname).not.toBe("checkout.stripe.com");
  expect(await queryLocalD1({ sql: purchaseQuery(buyer) })).toBe("[]");
  expect(await queryLocalD1({ sql: "SELECT COUNT(*) FROM promotion_checkout_admission WHERE json_extract(checkoutContext,'$.actorId')="
    + sqlStringLiteral(buyer.userId) })).toBe("0");
  return { userId: buyer.userId, workspaceId: buyer.workspaceId, observedAt: Date.now(), purchases: 0, admissions: 0 };
}

export async function replaySandboxLimitsCheckout({ buyer, original }: { buyer: PromotionBrowserActor; original: SandboxLimitsPurchase }) {
  const before = await originalAdmission(original);
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" });
  await submitSandboxCheckout({ page: buyer.page,
    button: buyer.page.getByRole("button", { name: copy.checkoutRetry, exact: true }),
    workspaceId: buyer.workspaceId, productRef: original.productRef, deadline: Date.now() + timeout,
    expected: "paid", originalRequestKey: original.requestKey });
  expect(new URL(buyer.page.url()).hostname).not.toBe("checkout.stripe.com");
  const rows: SandboxLimitsPurchase[] = JSON.parse(await queryLocalD1({ sql: purchaseQuery(buyer) }));
  expect(rows).toEqual([original]);
  expect(await originalAdmission(original)).toEqual(before);
  return { purchase: original, admission: JSON.parse(before), observedAt: Date.now() };
}

async function openCodeForm({ buyer, fixture, code }: { buyer: PromotionBrowserActor; fixture: PromotionSandboxFixture; code: SandboxResource }) {
  if (!code.code) {
    throw new Error("sandbox_limits_code_required");
  }
  await openPromotionPath({ page: buyer.page, pathname: "/dashboard/billing/history" });
  const t = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.BillingPlatform" });
  const button = buyer.page.getByRole("button", { name: t("purchase", { name: fixture.product.name }), exact: true });
  await fillPromotionField({ scope: buyer.page.locator("form").filter({ has: button }), label: copy.discountCode, value: code.code });
  return button;
}

function purchaseQuery(buyer: PromotionBrowserActor) {
  return `SELECT json_group_array(json_object('purchaseId',id,'requestKey',requestKey,'checkoutSessionId',checkoutSessionId,
    'discount',json(discountSnapshot),'productRef',json_object('id',productId,'revision',productRevision))) FROM billing_purchase WHERE actorId=${sqlStringLiteral(buyer.userId)}
    AND workspaceId=${sqlStringLiteral(buyer.workspaceId)}`;
}

async function originalAdmission(original: SandboxLimitsPurchase) {
  const rows = await queryLocalD1({ sql: `SELECT json_group_array(json_object('admissionId',admissionId,'requestKey',requestKey,
    'providerObjectId',providerObjectId,'requestPayload',requestPayload,'snapshot',json(snapshot))) FROM promotion_checkout_admission
    WHERE providerObjectId=${sqlStringLiteral(original.checkoutSessionId)}` });
  expect(JSON.parse(rows)).toHaveLength(1);
  return rows;
}

export interface SandboxLimitsPurchase {
  purchaseId: string; requestKey: string; checkoutSessionId: string; productRef: { id: string; revision: number };
  discount: { baseAmountMinor: number; expectedDiscountMinor: number; expectedTotalMinor: number;
    resourceId: string; couponId: string; promotionCodeId: string | null };
}
