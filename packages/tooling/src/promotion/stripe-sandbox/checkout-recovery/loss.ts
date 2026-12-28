/** @aiPurpose Lose only the owned native Session result after retaining its original provider identity. */
import type Stripe from "stripe";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { stripeCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { requireSetup } from "./authority";
import type { SandboxCheckoutNativeOriginal, SandboxCheckoutRecoveryAuthority, SandboxCheckoutRecoveryOriginal } from "./contracts";

const activeClients = new WeakSet<Stripe>();
const LOST_RESULT = "sandbox_checkout_recovery:result_lost";

export async function loseOriginalCheckoutResult({ stripe, authority, readOriginal, attempt, capture, start }: {
  stripe: Stripe;
  authority: SandboxCheckoutRecoveryAuthority;
  readOriginal: () => Promise<SandboxCheckoutNativeOriginal | null>;
  attempt: (original: SandboxCheckoutNativeOriginal) => Promise<void>;
  capture: (original: SandboxCheckoutRecoveryOriginal) => Promise<void>;
  start: () => Promise<unknown>;
}): Promise<{ observed: SandboxCheckoutRecoveryOriginal | null; lost: boolean }> {
  requireSetup(!activeClients.has(stripe), "setup_busy");
  const sessions = stripe.checkout.sessions;
  const originalCreate = sessions.create;
  let observed: SandboxCheckoutRecoveryOriginal | null = null;
  let attempted = false;
  activeClients.add(stripe);
  sessions.create = async (params, options) => {
    if (!isNativeCheckoutCreate({ params, options })) {
      return originalCreate.call(sessions, params, options);
    }
    const original = await readOriginal();
    if (!original || (params?.client_reference_id !== original.purchase.id
      && options?.idempotencyKey !== `billing-purchase:${original.purchase.id}`)) {
      return originalCreate.call(sessions, params, options);
    }
    requireSetup(!attempted, "duplicate_create");
    attempted = true;
    requireSetup(params !== undefined, "create_parameters");
    assertOriginalCreate({ original, authority, params, options });
    await attempt(original);
    const session = await originalCreate.call(sessions, params, options);
    // Retain an observed ID before validation/persistence can fail; it must never authorize another create.
    observed = describeOriginal({ original, session, authority });
    assertOwnedSession({ session, original: observed });
    requireSetup(session.status === "open" && session.payment_status === "unpaid", "original_session_not_open_unpaid");
    await capture(observed);
    throw new Error(LOST_RESULT);
  };
  try {
    await start();
    return { observed, lost: false };
  } catch (error) {
    return { observed, lost: error instanceof Error && error.message === LOST_RESULT };
  } finally {
    sessions.create = originalCreate;
    activeClients.delete(stripe);
  }
}

export function assertOwnedSession({ session, original }: {
  session: Stripe.Checkout.Session; original: SandboxCheckoutRecoveryOriginal;
}): void {
  const customerId = typeof session.customer === "string" ? session.customer : session.customer?.id;
  requireSetup(session.object === "checkout.session" && session.id === original.sessionId && session.livemode === false
    && session.client_reference_id === original.purchaseId && customerId === original.customerId
    && session.integration_identifier === `billing_${original.purchaseId}`, "session_identity");
}

function assertOriginalCreate({ original, authority, params, options }: {
  original: SandboxCheckoutNativeOriginal; authority: SandboxCheckoutRecoveryAuthority;
  params: Stripe.Checkout.SessionCreateParams; options: Stripe.RequestOptions | undefined;
}): void {
  const purchase = original.purchase;
  requireSetup(canonical({
    target: purchase.target, productRef: purchase.productRef, quantity: purchase.quantity,
    actorId: purchase.actorId, requestKey: purchase.requestKey
  }) === canonical({
    target: authority.checkout.target,
    productRef: authority.checkout.productRef, quantity: authority.checkout.quantity,
    actorId: authority.checkout.actorId, requestKey: authority.checkout.requestKey
  }), "original_command");
  requireSetup(purchase.binding.accountId === authority.accountId && purchase.binding.mode === "test"
    && purchase.binding.provider === "stripe" && purchase.customerId && !purchase.checkoutSessionId
    && !original.admissionSessionId, "original_identity");
  requireSetup(options?.idempotencyKey === `billing-purchase:${purchase.id}`
    && canonical(options) === canonical({ idempotencyKey: `billing-purchase:${purchase.id}` }), "create_authority");
  const discount = stripeCheckoutDiscount(purchase.discountSnapshot);
  const expected: Stripe.Checkout.SessionCreateParams = {
    mode: purchase.binding.verifiedPrice.interval ? "subscription" : "payment", ui_mode: "hosted_page",
    success_url: authority.checkout.returnUrl, cancel_url: authority.checkout.returnUrl,
    line_items: [{ price: purchase.binding.priceId, quantity: purchase.quantity }], customer: purchase.customerId,
    ...(purchase.discountSnapshot && discount ? { discounts: [discount], expires_at: Math.floor(purchase.discountSnapshot.createBefore / 1000) } : {}),
    client_reference_id: purchase.id, integration_identifier: `billing_${purchase.id}`,
  };
  requireSetup(canonical(params) === canonical(expected), "create_parameters");
}

function describeOriginal({ original, session, authority }: {
  original: SandboxCheckoutNativeOriginal; session: Stripe.Checkout.Session; authority: SandboxCheckoutRecoveryAuthority;
}): SandboxCheckoutRecoveryOriginal {
  requireSetup(typeof session.id === "string" && session.id.startsWith("cs_"), "session_id");
  return {
    purchaseId: original.purchase.id, target: authority.checkout.target, sessionId: session.id,
    admissionId: original.admissionId, customerId: original.purchase.customerId!, actorId: authority.checkout.actorId,
    workspaceId: authority.checkout.target.workspaceId, requestKey: authority.checkout.requestKey
  };
}

function isNativeCheckoutCreate({ params, options }: {
  params: Stripe.Checkout.SessionCreateParams | undefined; options: Stripe.RequestOptions | undefined;
}): boolean {
  return options?.idempotencyKey?.startsWith("billing-purchase:") === true
    || Boolean(params?.client_reference_id && params.integration_identifier === `billing_${params.client_reference_id}`);
}
