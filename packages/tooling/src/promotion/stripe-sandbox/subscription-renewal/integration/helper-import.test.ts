import { expect, test } from "vitest";

test("complete renewal helper imports through the original Node E2E dependency graph", async () => {
  const helper = await import("@xsaas/app/tests/e2e/promotion-sandbox-renewal.ts");
  expect(helper.renewOriginalSandboxSubscription).toBeTypeOf("function");
});
