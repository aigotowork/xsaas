/** @aiPurpose Verify localized recovery presentation and that server render dispatches no provider work. */
import { renderToStaticMarkup } from "react-dom/server";
import { expect, test, vi } from "vitest";
import { AdminConsoleProvider } from "@xsaas/saas-admin/features/_components/console/console-provider.tsx";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { DEFAULT_LOCALE, ENABLED_LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { CheckoutRecoveryInspection, CheckoutRecoveryLocal } from "@xsaas/saas-server/modules/billing/commerce/recovery/contracts.ts";
import type { Purchase } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";
import { CheckoutRecoveryBlock, CheckoutRecoveryLocalView } from "./block";
import { CheckoutRecoveryInspectionView } from "./inspection";

const actions = vi.hoisted(() => ({ read: vi.fn(), inspect: vi.fn(), recover: vi.fn() }));
vi.mock("@xsaas/app/generated/browser/admin-billing.ts", () => ({
  readCheckoutRecoveryAction: actions.read, inspectCheckoutRecoveryAction: actions.inspect, recoverCheckoutLinkAction: actions.recover,
}));

const lookup = { purchaseId: "purchase", target: { workspaceId: "workspace" } };
const purchase: Purchase = {
  id: lookup.purchaseId, target: lookup.target, actorId: "buyer", requestKey: "buyer-key",
  productRef: { id: "product", revision: 1 }, binding: {
    provider: "stripe", accountId: "acct_original", mode: "test", productRef: { id: "product", revision: 1 },
    productId: "prod_original", priceId: "price_original", verifiedPrice: { currency: "usd", amountMinor: 100 },
  }, discountSnapshot: null, quantity: 1, status: "pending", customerId: "cus_original", checkoutSessionId: null,
  checkoutUrl: null, subscriptionId: null, subscriptionItemId: null, cancelAt: null,
  createdAt: 1_800_000_000_000,
};
const local: CheckoutRecoveryLocal = { purchase, admissionId: "admission", admissionSessionId: null, link: "unlinked",
  createRetryBefore: 1_800_000_100_000, paymentFacts: { phase: "no_facts", count: 0, unprocessed: 0 } };
function inspection(resolution: CheckoutRecoveryInspection["resolution"]): CheckoutRecoveryInspection {
  return { local, scope: purchase.binding, observedAt: purchase.createdAt, resolution,
    discovery: "owned_customer", coverage: resolution === "incomplete" ? "incomplete" : "complete", candidates: [],
    sessionId: resolution === "verified_original" ? "cs_original" : null, reasons: [] };
}

test.each(ENABLED_LOCALES)("localized purchase region presents explicit inspection and no mount dispatch in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin.Billing.CommerceConsole.checkoutRecovery;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><AdminConsoleProvider>
    <CheckoutRecoveryBlock initial={local} staffUserId="staff" lookup={lookup} />
  </AdminConsoleProvider></AppIntlProvider>);
  for (const text of [copy.title, copy.inspect, copy.refreshLocal, copy.links.unlinked, copy.facts.no_facts, copy.paymentIndependent]) {
    expect(markup).toContain(text);
  }
  expect(markup).toContain('data-checkout-recovery-command="loading"');
  expect(actions.read).not.toHaveBeenCalled();
  expect(actions.inspect).not.toHaveBeenCalled();
  expect(actions.recover).not.toHaveBeenCalled();
});

test.each(["unlinked", "purchase_only", "admission_only", "linked", "conflict"] as const)("local %s links retain independently pending payment facts", async (link) => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Admin.Billing.CommerceConsole.checkoutRecovery;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider>
    <CheckoutRecoveryLocalView local={{ ...local, link, paymentFacts: { phase: "pending", count: 2, unprocessed: 1 } }} />
  </AdminConsoleProvider></AppIntlProvider>);
  expect(markup).toContain(copy.links[link]);
  expect(markup).toContain(copy.facts.pending);
  expect(markup).not.toContain(copy.facts.recorded);
});

test.each(["verified_original", "no_match_in_population", "incomplete", "ambiguous", "conflict", "unavailable"] as const)("inspection %s keeps native resolution and cannot dispatch recovery itself", async (resolution) => {
  const messages = await loadCatalog(DEFAULT_LOCALE);
  const copy = messages.Client.Admin.Billing.CommerceConsole.checkoutRecovery;
  const markup = renderToStaticMarkup(<AppIntlProvider locale={DEFAULT_LOCALE} messages={messages}><AdminConsoleProvider>
    <CheckoutRecoveryInspectionView inspection={inspection(resolution)} />
  </AdminConsoleProvider></AppIntlProvider>);
  expect(markup).toContain(copy.resolutions[resolution]);
  expect(markup).toContain(`data-checkout-recovery-resolution="${resolution}"`);
  expect(markup).not.toContain("<form");
  expect(markup.includes("cs_original")).toBe(resolution === "verified_original");
  if (resolution === "no_match_in_population") {
    expect(markup).toContain(copy.emptyPopulation);
  }
});
