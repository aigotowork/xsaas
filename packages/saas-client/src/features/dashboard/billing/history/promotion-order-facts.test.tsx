/** @aiPurpose Pin unknown versus zero monetary facts and separate recurring payments in customer order output. */
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { clientPromotionCustomerordersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { DEFAULT_LOCALE, LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { PromotionOrderFacts as OrderFactsComponent } from "@xsaas/saas-client/features/dashboard/billing/history/promotion-order-facts.tsx";

const { PromotionOrderFacts } = await import("@xsaas/saas-client/features/dashboard/billing/history/promotion-order-facts.tsx");
const messages = await loadCatalog(DEFAULT_LOCALE);
type PurchaseOrderFacts = NonNullable<Parameters<typeof OrderFactsComponent>[0]["purchases"]["items"][number]["orderFacts"]>;
type PurchaseOrderPayment = PurchaseOrderFacts["payments"][number];

function renderFacts(facts: PurchaseOrderFacts) {
  return renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><PromotionOrderFacts purchases={purchases(facts)} locale={DEFAULT_LOCALE} /></AppIntlProvider>);
}

function purchases(facts: PurchaseOrderFacts): Parameters<typeof OrderFactsComponent>[0]["purchases"] {
  return { items: [{
    id: facts.purchaseId, target: { workspaceId: "authorized-personal" }, productRef: { id: "product", revision: 1 },
    quantity: 1, createdAt: new Date(1000).toISOString(), status: "paid", fulfillmentStatus: "succeeded", reviewRequired: false, orderFacts: facts,
  }], nextCursor: null };
}

function payment(overrides: Partial<PurchaseOrderPayment> = {}): PurchaseOrderPayment {
  return {
    paymentId: "invoice-initial", state: "paid", paidAt: new Date(1000).toISOString(), currency: "USD",
    grossMinor: 1200, discountMinor: 200, taxMinor: 0, totalMinor: 1000, creditMinor: 0, cashPaidMinor: 1000, refundedMinor: 0,
    disputed: false, discountState: "applied", comparison: "match", completeness: "complete", discounts: [], ...overrides,
  };
}

describe("safe order monetary facts", () => {
  it("shows frozen expected terms separately from each actual payment without summing renewals", async () => {
    const facts: PurchaseOrderFacts = {
      purchaseId: "order", completeness: "complete",
      expected: { currency: "USD", grossMinor: 1200, discountMinor: 200, totalBeforeTaxMinor: 1000, couponId: "private-coupon", promotionCodeId: "private-code" },
      payments: [payment(), payment({ paymentId: "invoice-renewal", grossMinor: 500, discountMinor: 0, totalMinor: 500, cashPaidMinor: 500, comparison: "not_comparable", discountState: "none" })],
    };
    const markup = renderFacts(facts);
    const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerordersMessages });
    expect(markup).toContain(t.expected());
    expect(markup).toContain(t.actual());
    expect(markup).toContain("invoice-initial");
    expect(markup).toContain("invoice-renewal");
    expect(markup).toContain(t.comparison.not_comparable());
    const formatter = new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency: "USD" });
    expect(markup).toContain(formatter.format(10));
    expect(markup).toContain(formatter.format(5));
    expect(markup).not.toContain(formatter.format(15));
    expect(markup).not.toMatch(/private-coupon|private-code|authorized-personal/);
  });

  it("renders a trusted zero as zero while leaving unknown fields unrecorded", async () => {
    const facts: PurchaseOrderFacts = { purchaseId: "order", completeness: "review", expected: null,
      payments: [payment({ grossMinor: null, taxMinor: null, cashPaidMinor: 0, totalMinor: 0, comparison: "unrecorded", completeness: "review" })] };
    const markup = renderFacts(facts);
    const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerordersMessages });
    const zero = new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency: "USD" }).format(0);
    expect(markup).toContain(`<dt class="text-muted-foreground">${t.cash()}</dt><dd>${zero}</dd>`);
    expect(markup).toContain(`<dt class="text-muted-foreground">${t.tax()}</dt><dd>${t.unrecorded()}</dd>`);
    expect(markup).toContain(t.completeness.review());
  });

  it("keeps known minor units when currency is unknown and respects zero-decimal currencies", async () => {
    const facts: PurchaseOrderFacts = { purchaseId: "order", completeness: "review", expected: null,
      payments: [payment({ paymentId: "unknown-currency", currency: null, grossMinor: 123 }), payment({ paymentId: "yen", currency: "JPY", grossMinor: 123 })] };
    const markup = renderFacts(facts);
    const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerordersMessages });
    expect(markup).toContain(t.minorUnits({ amount: new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale).format(123) }));
    expect(markup).toContain(new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency: "JPY" }).format(123));
  });

  it.each([
    { currency: "JPY", amount: 1234, major: 1234 },
    { currency: "KWD", amount: 1234, major: 1.234 },
    { currency: "ISK", amount: 500, major: 5 },
    { currency: "UGX", amount: 500, major: 5 },
  ])("keeps expected and paid $currency facts in the same charge units", async ({ currency, amount, major }) => {
    const facts: PurchaseOrderFacts = {
      purchaseId: "currency-order", completeness: "complete",
      expected: { currency, grossMinor: amount, discountMinor: 0, totalBeforeTaxMinor: amount, couponId: "fixture-coupon", promotionCodeId: null },
      payments: [payment({ currency, grossMinor: amount, totalMinor: amount, cashPaidMinor: amount })],
    };
    const markup = renderFacts(facts);
    const t = await getMessages({ locale: DEFAULT_LOCALE, module: clientPromotionCustomerordersMessages });
    const value = new Intl.NumberFormat(LOCALE_DESCRIPTORS[DEFAULT_LOCALE].intlLocale, { style: "currency", currency }).format(major);
    const row = renderToStaticMarkup(<><dt className="text-muted-foreground">{t.gross()}</dt><dd>{value}</dd></>);
    expect(markup.split(row)).toHaveLength(3);
  });
});
