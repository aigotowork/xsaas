import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { createCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { fixture } from "@xsaas/saas-server/modules/billing/catalog/tests/fixtures.ts";
import { createPublicPricingReader } from "./pricing";

vi.mock("server-only", () => ({}));

test("disabled checkout keeps sale explanations readable without consulting a provider", async () => {
  const readReadiness = vi.fn(async () => ({ status: "ready" }));
  const reader = createPublicPricingReader({
    registry: createCatalogRegistry(fixture()), content: { get: () => null }, readReadiness,
    readConfig: async () => ({ isBillingEnabled: true, isBillingCheckoutEnabled: false }),
  });
  const result = await reader.read({ locale: DEFAULT_LOCALE });
  expect(result.products).toHaveLength(1);
  expect(result.products[0].benefits.length).toBeGreaterThan(0);
  expect(result.products[0].purchasable).toBe(false);
  expect(readReadiness).not.toHaveBeenCalled();
});

test("separate injected readiness results cannot change another reader's sale decisions", async () => {
  const dependencies = {
    registry: createCatalogRegistry(fixture()), content: { get: () => null },
    readConfig: async () => ({ isBillingEnabled: true, isBillingCheckoutEnabled: true }),
  };
  const ready = createPublicPricingReader({ ...dependencies, readReadiness: async () => ({ status: "ready" }) });
  const unavailable = createPublicPricingReader({ ...dependencies, readReadiness: async () => ({ status: "unavailable" }) });
  expect((await ready.read({ locale: DEFAULT_LOCALE })).products[0].purchasable).toBe(true);
  expect((await unavailable.read({ locale: DEFAULT_LOCALE })).products[0].purchasable).toBe(false);
  expect((await ready.read({ locale: DEFAULT_LOCALE })).products[0].purchasable).toBe(true);
});
