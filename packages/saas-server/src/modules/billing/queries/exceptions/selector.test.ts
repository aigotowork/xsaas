import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { LOCALE_DESCRIPTORS } from "@xsaas/app/config/i18n/config.ts";
/** @aiPurpose Pin investigation populations and their explanatory UI thresholds. */
import { expect, test } from "vitest";
import { BILLING_EXCEPTION_POLICY, selectBillingExceptionRule } from "./selector";
const en = await loadCatalog("en");
const es = await loadCatalog("es");
const zh = await loadCatalog("zh");

const NOW = Date.UTC(2026, 10, 1);

test("normal future scheduling is excluded and automatic retry remains a separate population", () => {
  expect(
    selectBillingExceptionRule({
      category: "fulfillment_blocked",
      observedAt: NOW,
    }),
  ).toEqual({ source: "fulfillment", statuses: ["blocked"], dueBefore: NOW });
  expect(
    selectBillingExceptionRule({
      category: "fulfillment_retry_wait",
      observedAt: NOW,
    }),
  ).toEqual({
    source: "fulfillment",
    statuses: ["retry_wait"],
    dueBefore: NOW,
  });
  expect(
    selectBillingExceptionRule({
      category: "fulfillment_overdue",
      observedAt: NOW,
    }),
  ).toEqual({
    source: "fulfillment",
    statuses: ["scheduled", "pending", "processing"],
    dueBefore: NOW - BILLING_EXCEPTION_POLICY.fulfillmentDelayMs,
  });
});

test("review and processing markers represent independent payment populations", () => {
  expect(
    selectBillingExceptionRule({ category: "payment_review", observedAt: NOW }),
  ).toMatchObject({
    statuses: ["refunded", "disputed"],
    requiresReview: true,
    unprocessed: false,
  });
  expect(
    selectBillingExceptionRule({
      category: "payment_delayed",
      observedAt: NOW,
    }),
  ).toMatchObject({
    statuses: ["paid"],
    unprocessed: true,
    recordedBefore: NOW - BILLING_EXCEPTION_POLICY.paymentDelayMs,
  });
});

test("usage investigation never includes terminal states and copy receives the actual policy values", async () => {
  expect(
    selectBillingExceptionRule({
      category: "usage_reconciliation",
      observedAt: NOW,
    }),
  ).toMatchObject({ statuses: ["reconciliation_required"] });
  expect(
    selectBillingExceptionRule({ category: "usage_stale", observedAt: NOW }),
  ).toMatchObject({
    statuses: ["reserved", "started"],
    updatedBefore: NOW - BILLING_EXCEPTION_POLICY.usageStaleMs,
  });
  const policyMinutes = {
    fulfillment: BILLING_EXCEPTION_POLICY.fulfillmentDelayMs / 60_000,
    payment: BILLING_EXCEPTION_POLICY.paymentDelayMs / 60_000,
    usage: BILLING_EXCEPTION_POLICY.usageStaleMs / 60_000,
  };
  for (const { locale, catalog } of [{ locale: "en", catalog: en }, { locale: "es", catalog: es }, { locale: "zh", catalog: zh }] as const) {
    const copy = catalog.Client.Admin.Billing.WorkbenchConsole;
    const t = await getTranslator({ locale, namespace: "Client.Admin.Billing.WorkbenchConsole" });
    const rendered = t("policy", policyMinutes);
    const numbers = new Intl.NumberFormat(LOCALE_DESCRIPTORS[locale].intlLocale);
    for (const [token, minutes] of Object.entries(policyMinutes)) {
      expect(copy.policy).toMatch(new RegExp(`\\{${token}(?:\\s*,|\\})`));
      expect(rendered).toContain(numbers.format(minutes));
    }
    expect(rendered).not.toContain("{");
    expect(copy.reviewDescription.length).toBeGreaterThan(0);
  }
});
