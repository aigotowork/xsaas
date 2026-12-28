/** @aiPurpose Connect one retained real-Sandbox original descriptor to the unchanged production staff browser journey. */
import { readFile, writeFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { chromium } from "playwright";
import { getAppCookie } from "./app-frame";
import { SESSION_COOKIE_NAME } from "../../config/constants";
import { getE2ERuntimeEnv } from "./e2e-environment.mjs";
import { SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { runOriginalCheckoutRecoveryJourney } from "./billing-checkout-recovery-journey";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import type { CheckoutBootstrapReceipt } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/integration/lifecycle.ts";
import { cleanupOriginalCheckout } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/cleanup.ts";
import { assertOwnedSession } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/loss.ts";
import { createStripeSandboxClient } from "@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs";
import { loadCheckoutExecutionFixture } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/integration/fixture.ts";
import { resolveApplicationContext } from "@xsaas/tooling/application/context.mjs";
import type { SandboxCheckoutRecoveryOriginal, SandboxCheckoutSetupResult } from "@xsaas/tooling/promotion/stripe-sandbox/checkout-recovery/contracts.ts";

test("recover the actual original Session and replay the same staff command after its successful reply is lost", async () => {
  if (process.env.PROMOTION_STRIPE_SANDBOX_OPT_IN !== "1" || process.env.PROMOTION_STRIPE_SANDBOX_CHECKOUT_RECOVERY !== "1") {
    throw new Error("checkout_execution:journey_opt_in_required");
  }
  const phase = process.env.PROMOTION_CHECKOUT_PHASE ?? "journey";
  if (phase === "cleanup" || phase === "reread") {
    await observeNativeOriginal(phase);
    return;
  }
  expect(phase).toBe("journey");
  const bootstrapPath = process.env.PROMOTION_CHECKOUT_BOOTSTRAP_RECEIPT;
  const setupPath = process.env.PROMOTION_CHECKOUT_SETUP_RECEIPT;
  const outputPath = process.env.PROMOTION_CHECKOUT_JOURNEY_RECEIPT;
  if (!bootstrapPath || !setupPath || !outputPath) {
    throw new Error("checkout_execution:journey_receipts_required");
  }
  const bootstrap: CheckoutBootstrapReceipt = JSON.parse(await readFile(bootstrapPath, "utf8"));
  const setup: SandboxCheckoutSetupResult = JSON.parse(await readFile(setupPath, "utf8"));
  expect(setup.status).toBe("ready");
  if (!setup.original) {
    throw new Error("checkout_execution:original_missing");
  }
  expect(setup.original.actorId).toBe(bootstrap.buyer.userId);
  expect(setup.original.workspaceId).toBe(bootstrap.buyer.workspaceId);
  await signInWithPassword({ email: bootstrap.staff.email, password: SEEDED_USER_PASSWORD });
  const trustedStaff = await queryLocalD1({ sql: `SELECT id FROM user WHERE email=${sqlStringLiteral(bootstrap.staff.email)} AND role='admin' AND bannedAt IS NULL` });
  expect(trustedStaff).toBe(bootstrap.staff.userId);
  expect(trustedStaff).not.toBe(setup.original.actorId);
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  if (!session) {
    throw new Error("checkout_execution:staff_session_missing");
  }
  const browser = await chromium.launch({ headless: true });
  try {
    const context = await browser.newContext();
    await context.addCookies([{ name: SESSION_COOKIE_NAME, value: session, url: getE2ERuntimeEnv().E2E_BASE_URL }]);
    const page = await context.newPage();
    const result = await runOriginalCheckoutRecoveryJourney({ page,
      original: { purchaseId: setup.original.purchaseId, target: setup.original.target,
        sessionId: setup.original.sessionId, admissionId: setup.original.admissionId, staffUserId: trustedStaff },
      querySql: queryLocalD1, loseSuccessfulReply: true });
    expect(result.command.requestKey).not.toBe(setup.original.requestKey);
    await writeFile(outputPath, JSON.stringify({ runId: bootstrap.runId, original: setup.original, staffUserId: trustedStaff, ...result }) + "\n",
      { mode: 0o600, flag: "wx" });
  } finally {
    await browser.close();
  }
}, scaleE2ETimeout(90_000));

async function observeNativeOriginal(phase: "cleanup" | "reread") {
  const authorityPath = process.env.PROMOTION_CHECKOUT_AUTHORITY_FILE;
  const outputPath = process.env.PROMOTION_CHECKOUT_NATIVE_RESULT;
  const raw = process.env.PROMOTION_CHECKOUT_ORIGINAL;
  const runId = process.env.PROMOTION_STRIPE_SANDBOX_RUN_ID;
  if (!authorityPath || !outputPath || !raw || !runId) {
    throw new Error("checkout_execution:native_cleanup_input_required");
  }
  const fixture = await loadCheckoutExecutionFixture({ authorityPath, projectRoot: resolveApplicationContext().hostRoot, runId });
  const original: SandboxCheckoutRecoveryOriginal | null = JSON.parse(raw);
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.authority.accountId });
  let result: unknown;
  if (phase === "cleanup") {
    result = await cleanupOriginalCheckout({ authority: fixture.authority, original, stripe });
  } else if (!original) {
    result = { status: "unknown", reason: "no_observed_session", absenceProved: false };
  } else {
    const session = await stripe.checkout.sessions.retrieve(original.sessionId);
    assertOwnedSession({ session, original });
    result = { sessionId: session.id, status: session.status, paymentStatus: session.payment_status,
      customerId: original.customerId, accountId: fixture.authority.accountId, mode: "test" };
  }
  await writeFile(outputPath, JSON.stringify(result) + "\n", { mode: 0o600, flag: "wx" });
  if (phase === "reread" && original) {
    expect(result).toMatchObject({ sessionId: original.sessionId, status: "expired", paymentStatus: "unpaid" });
  }
}
