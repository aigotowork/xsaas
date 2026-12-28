/** @aiPurpose Extend the original paid native subscription with a bounded same-Customer clock renewal. */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { expect } from "vitest";
import type Stripe from "stripe";
import { createStripeSandboxClient } from "@xsaas/tooling/promotion/stripe-sandbox/manifest.mjs";
import { advanceSandboxRenewalClock, observeSandboxClockAttachment, type SandboxClockAttachment } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/provider.ts";
import { resumeSandboxRenewal } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/integration/renewal.ts";
import { signSandboxRenewalEnvelope, type SandboxOverlayAuthority } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/overlay.ts";
import type { SandboxSubscriptionScope } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/evidence.ts";
import type { SandboxNativeRenewalInput } from "@xsaas/tooling/promotion/stripe-sandbox/subscription-renewal/native-clock.ts";
import { runSandboxInvoiceRecovery } from "@xsaas/tooling/promotion/stripe-sandbox/invoice-recovery/journey.ts";
import type { ReferralSandboxEvidence } from "@xsaas/tooling/promotion/stripe-sandbox/referral-payments/evidence.ts";
import { getE2ERuntimeEnv, scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import type { PromotionSandboxFixture } from "./promotion-sandbox-fixture";
import type { SandboxPaymentObservation } from "./promotion-sandbox-checkout";
import type { SandboxReferralJourney } from "./promotion-sandbox-referral";

const POLL_TIMEOUT = scaleE2ETimeout(180_000);

/** @aiUsage Call only after all original first-invoice/quote assertions; the caller retains original listener forwarding proof. */
export async function renewOriginalSandboxSubscription({ fixture, journey, payment, authority, runStartedAtSeconds, verifyOriginalDelivery }: {
  fixture: PromotionSandboxFixture; journey: SandboxReferralJourney; payment: SandboxPaymentObservation;
  authority: SandboxOverlayAuthority; runStartedAtSeconds: number; verifyOriginalDelivery: (eventId: string) => Promise<unknown>;
}) {
  const baseUrl = new URL(getE2ERuntimeEnv().E2E_BASE_URL);
  if (process.env.PROMOTION_STRIPE_SANDBOX_RENEWAL !== "1" || fixture.mode !== "test" || fixture.product.kind !== "subscription"
    || fixture.product.interval !== "month" || !["127.0.0.1", "localhost", "[::1]"].includes(baseUrl.hostname)
    || authority.runId !== fixture.runId || authority.accountId !== fixture.accountId || !payment.subscriptionId || !payment.invoiceId) {
    throw new Error("sandbox_native_monthly_renewal_activation_required");
  }
  const stripe = createStripeSandboxClient({ expectedAccountId: fixture.accountId });
  const raw = await queryLocalD1({ sql: "SELECT json_object('customerId',customerId,'subscriptionItemId',subscriptionItemId) FROM billing_purchase WHERE id="
    + sqlStringLiteral(payment.purchaseId) + " AND accountId=" + sqlStringLiteral(fixture.accountId) + " AND providerMode='test'" });
  const purchase: { customerId: string; subscriptionItemId: string } = JSON.parse(raw);
  const scope: SandboxSubscriptionScope = { runId: fixture.runId, runStartedAtSeconds, accountId: fixture.accountId, mode: "test",
    apiVersion: fixture.apiVersion, buyerUserId: journey.buyer.userId, buyerWorkspaceId: journey.buyer.workspaceId,
    purchaseId: payment.purchaseId, checkoutSessionId: payment.checkoutSessionId, customerId: purchase.customerId,
    subscriptionId: payment.subscriptionId, subscriptionItemId: purchase.subscriptionItemId, firstInvoiceId: payment.invoiceId,
    productId: fixture.product.productId, priceId: fixture.product.priceId, productRef: { id: fixture.product.id, revision: fixture.product.revision },
    currency: fixture.product.currency, amountMinor: fixture.product.amountMinor, interval: "month" };
  const receiptPath = process.env.PROMOTION_STRIPE_SANDBOX_BROWSER_RECEIPT;
  if (!receiptPath) {
    throw new Error("sandbox_renewal_private_receipt_path_required");
  }
  const directory = dirname(receiptPath);
  const { settled, renewalInvoiceId, provider } = await resumeSandboxRenewal({ stripe, scope, directory,
    waitAttachment: ({ commandPath, attachment }) => attachmentReady({ stripe, commandPath, attachment }),
    waitReady: (commandPath) => ready({ stripe, commandPath }), waitPaid: async (invoiceId) => {
      let paid: Stripe.Invoice | undefined;
      await expect.poll(async () => {
        const invoice = await stripe.invoices.retrieve(invoiceId);
        paid = invoice;
        return invoice.status;
      }, { timeout: POLL_TIMEOUT }).toBe("paid");
      if (!paid) {
        throw new Error("sandbox_renewal_original_paid_invoice_missing");
      }
      return paid;
    } });
  await retain({ path: join(directory, "p2-provider-evidence.json"), value: { scope, provider,
    clockId: provider.clock.id, deletesAfter: provider.clock.deletes_after, cleanup: "retained_until_automatic_expiry" } });
  const deliveries = [];
  for (const event of provider.events) {
    deliveries.push({ eventId: event.id, delivery: await verifyOriginalDelivery(event.id) });
  }
  const input: SandboxNativeRenewalInput = { scope, advance: settled, renewalInvoiceId,
    enrollmentId: journey.enrollmentId, campaignId: journey.campaignId, campaignRevision: 1, ruleKey: journey.ruleKey,
    referrerUserId: journey.referrer.userId, referrerWorkspaceId: journey.referrer.workspaceId };
  await retain({ path: join(directory, "p2-original-deliveries.json"), value: { scope, deliveries } });
  const response = await fetch(new URL("/__promotion_sandbox_renewal", baseUrl), { method: "POST", redirect: "error",
    headers: { "content-type": "application/json" }, body: await signSandboxRenewalEnvelope({ input, authority }) });
  if (!response.ok) {
    throw new Error("sandbox_renewal_native_clock_seam_refused");
  }
  const native: { checkpoint: ReferralSandboxEvidence; duplicate: ReferralSandboxEvidence } = await response.json();
  await retain({ path: join(directory, "p2-renewal-evidence.json"), value: { schemaVersion: 1, scope, provider, deliveries, native,
    observation: "provider_clock_native_service", wallClockSchedulerAccepted: false } });
  const experiment = process.env.PROMOTION_STRIPE_SANDBOX_INVOICE_RECOVERY;
  let recovery: unknown;
  if (experiment) {
    if (!["decline", "authentication"].includes(experiment) || !process.env.STRIPE_WEBHOOK_SECRET) {
      throw new Error("sandbox_invoice_recovery_activation");
    }
    recovery = await runSandboxInvoiceRecovery({ stripe, original: input, accepted: provider, baseline: native.duplicate,
      experiment: experiment === "decline" ? "decline" : "authentication", authority, directory, baseUrl,
      secret: process.env.STRIPE_WEBHOOK_SECRET, verifyOriginalDelivery,
      waitFor: async (operation) => { await expect.poll(operation, { timeout: POLL_TIMEOUT }).toBe(true); } });
  }
  return { scope, provider, deliveries, native, recovery, clockCleanup: "retained_until_automatic_expiry" as const };
}

async function attachmentReady({ stripe, commandPath, attachment }: {
  stripe: Stripe; commandPath: string; attachment: SandboxClockAttachment;
}) {
  let observation = attachment;
  await retain({ path: join(dirname(commandPath), "p2-clock-attachment." + observation.state + ".json"), value: observation });
  if (observation.state === "pending") {
    await expect.poll(async () => {
      observation = await observeSandboxClockAttachment({ stripe, commandPath, clockId: attachment.clock.id });
      await retain({ path: join(dirname(commandPath), "p2-clock-attachment." + observation.state + ".json"), value: observation });
      return observation.state;
    }, { timeout: POLL_TIMEOUT }).toBe("ready");
  }
  return observation;
}

async function ready({ stripe, commandPath }: { stripe: Stripe; commandPath: string }) {
  await expect.poll(async () => {
    const observation = await advanceSandboxRenewalClock({ stripe, commandPath });
    await retain({ path: join(dirname(commandPath), "p2-clock-owned.json"), value: { scope: observation.command.scope,
      command: observation.command, clockId: observation.clock.id, status: observation.clock.status,
      deletesAfter: observation.clock.deletes_after, cleanup: "retained_until_automatic_expiry" } });
    return observation.clock.status;
  }, { timeout: POLL_TIMEOUT }).toBe("ready");
}

async function retain({ path, value }: { path: string; value: unknown }) {
  await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  await writeFile(path, JSON.stringify(value) + "\n", { mode: 0o600 });
}
