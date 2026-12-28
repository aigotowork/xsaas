/** @aiPurpose Retain actual fixture-account identities after native sign-in/personal-workspace creation. */
import { writeFile } from "node:fs/promises";
import { chromium } from "playwright";
import { expect, test } from "vitest";
import { createPromotionBrowserActor } from "./promotion-workflow-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import type { CheckoutBootstrapReceipt } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/integration/lifecycle.ts";

test("bind actual empty buyer and trusted staff before generating Checkout authority", async () => {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1" || process.env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY !== "bootstrap") {
    throw new Error("checkout_execution:bootstrap_opt_in_required");
  }
  const path = process.env.PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT;
  const runId = process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID;
  if (!path || !runId) {
    throw new Error("checkout_execution:bootstrap_receipt_required");
  }
  // Refuse automatic/welcome campaigns before any account is provisioned; never erase their effects.
  expect(await queryLocalD1({ sql: "SELECT COUNT(*) FROM promotion_campaign" })).toBe("0");
  const browser = await chromium.launch({ headless: true });
  try {
    const staff = await createPromotionBrowserActor({ browser, role: "admin" });
    const buyer = await createPromotionBrowserActor({ browser });
    expect(staff.userId).not.toBe(buyer.userId);
    expect(await queryLocalD1({ sql: `SELECT role FROM user WHERE id=${sqlStringLiteral(staff.userId)}` })).toBe("admin");
    const workspace = sqlStringLiteral(buyer.workspaceId);
    const empty = await queryLocalD1({ sql: `SELECT
      (SELECT COUNT(*) FROM billing_purchase WHERE workspaceId=${workspace}) +
      (SELECT COUNT(*) FROM promotion_checkout_admission WHERE json_extract(checkoutContext,'$.actorId')=${sqlStringLiteral(buyer.userId)}) +
      (SELECT COUNT(*) FROM commerce_payment_snapshot WHERE workspaceId=${workspace}) +
      (SELECT COUNT(*) FROM billing_payment_fact WHERE purchaseId IN (SELECT id FROM billing_purchase WHERE workspaceId=${workspace})) +
      (SELECT COUNT(*) FROM billing_fulfillment WHERE workspaceId=${workspace}) +
      (SELECT COUNT(*) FROM billing_source WHERE workspaceId=${workspace}) +
      (SELECT COUNT(*) FROM billing_grant WHERE workspaceId=${workspace}) +
      (SELECT COUNT(*) FROM billing_ledger WHERE workspaceId=${workspace})` });
    expect(empty).toBe("0");
    const receipt: CheckoutBootstrapReceipt = { schemaVersion: 1, runId, baseUrl: getE2ERuntimeEnv().E2E_BASE_URL,
      staff: { userId: staff.userId, workspaceId: staff.workspaceId, email: staff.email },
      buyer: { userId: buyer.userId, workspaceId: buyer.workspaceId, email: buyer.email }, emptyWorkspace: true };
    await writeFile(path, JSON.stringify(receipt) + "\n", { mode: 0o600, flag: "wx" });
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(60_000));
