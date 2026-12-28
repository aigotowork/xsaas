/** @aiPurpose Exercise the real Sandbox helper import graph while preserving native server-only admission. */
import { expect, test } from "vitest";

test("Sandbox helpers load in Node without admitting server-only repositories", async () => {
  const [referral, fixture, checkout, limits, renewal] = await Promise.all([
    import("@xsaas/app/tests/e2e/promotion-sandbox-referral.ts"),
    import("@xsaas/app/tests/e2e/promotion-sandbox-fixture.ts"),
    import("@xsaas/app/tests/e2e/promotion-sandbox-checkout.ts"),
    import("@xsaas/app/tests/e2e/promotion-sandbox-limits.ts"),
    import("@xsaas/app/tests/e2e/promotion-sandbox-renewal.ts"),
  ]);
  expect(referral.createNativeSandboxKey).toBeTypeOf("function");
  expect(fixture.loadPromotionSandboxFixture).toBeTypeOf("function");
  expect(checkout.completeSandboxCheckout).toBeTypeOf("function");
  expect(limits.runSandboxLimitsJourney).toBeTypeOf("function");
  expect(renewal.renewOriginalSandboxSubscription).toBeTypeOf("function");

  await expect(import("@xsaas/saas-server/modules/promotion/repository/referral-payments/recovery-queries.ts"))
    .rejects.toThrow("This module cannot be imported from a Client Component module");
  await expect(import("@xsaas/saas-server/modules/promotion/repository/index.ts"))
    .rejects.toThrow("This module cannot be imported from a Client Component module");
});
