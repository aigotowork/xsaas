/** @aiPurpose Validate the explicit real-Sandbox browser handoff before any browser or application write. */
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";

/** @aiPurpose Load only an explicitly opted-in handoff for an isolated local preview. @aiUsage Does not read credentials or start the shared E2E setup. */
export async function loadPromotionSandboxFixture() {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1" || process.env.FEATURE_PROMOTION_ADMISSIONS_ENABLED !== "true") {
    throw new Error("promotion_sandbox_explicit_runtime_required");
  }
  const path = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_INPUT;
  if (!path || !process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT) {
    throw new Error("promotion_sandbox_input_and_receipt_paths_required");
  }
  const base = new URL(process.env.E2E_BASE_URL ?? "http://127.0.0.1:18788");
  if (!["127.0.0.1", "localhost", "[::1]"].includes(base.hostname)) {
    throw new Error("promotion_sandbox_isolated_local_preview_required");
  }
  const { readBrowserInput, STRIPE_SANDBOX_API_VERSION } = await import("@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs");
  const fixture = await readBrowserInput({ path, expectedAccountId: process.env.PROMOTION_STRIPE_SANDBOX_EXPECTED_ACCOUNT,
    expectedApiVersion: STRIPE_SANDBOX_API_VERSION, repoRoot: process.cwd() });
  const product = getCatalogRegistry().getProduct({ id: fixture.product.id, revision: fixture.product.revision });
  return { ...fixture, product: { ...fixture.product, name: product.name } };
}

export type PromotionSandboxFixture = Awaited<ReturnType<typeof loadPromotionSandboxFixture>>;
