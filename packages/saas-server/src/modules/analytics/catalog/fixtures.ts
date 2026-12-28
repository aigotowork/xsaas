import type { AnalyticsEligibilityInput, AnalyticsPolicy } from "../contracts";
import type { AnalyticsPurchaseInput } from "./commerce";

export function policyFixture(): AnalyticsPolicy {
  return {
    locales: ["en", "es"],
    items: [{ item_id: "starter-monthly", item_name: "Starter monthly", item_category: "subscription" }, { item_id: "extra-storage", item_name: "Extra storage", item_category: "addon" }],
    currencyMinorUnits: { USD: 2, JPY: 0, KWD: 3 },
    pages: [{ location: "https://example.test/pricing", title: "Pricing", type: "pricing" }, { location: "https://example.test/dashboard/[workspace]", title: "Dashboard", type: "dashboard" }],
    referrerOrigins: ["https://search.example"], coupons: ["launch"],
  };
}

export function purchaseFixture(): AnalyticsPurchaseInput {
  return {
    transaction: { namespace: "store_live", kind: "invoice", id: "in_confirmed001" }, status: "paid", paidAmountMinor: 3300,
    currency: "USD", lines: [{ lineKey: "line_a", itemId: "starter-monthly", quantity: 1, netAmountMinor: 2000 }, { lineKey: "line_b", itemId: "extra-storage", quantity: 2, netAmountMinor: 1000 }],
    complete: true, amountsReconciled: true, taxMinor: 300, coupon: "launch", appLocale: "en", policy: policyFixture(),
  };
}

export function eligibilityFixture(): AnalyticsEligibilityInput {
  const capturedAt = 1000;
  return {
    enabled: true, consent: "granted", sourceSurface: "web", occurredAt: capturedAt + 1000, now: capturedAt + 2000,
    context: { clientId: "123456.987654", sessionId: "1234567890", capturedAt, expiresAt: capturedAt + 60_000, consentRevision: "revision_1" }, currentConsentRevision: "revision_1",
  };
}
