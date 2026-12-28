/** @aiPurpose Expire only the retained original test Session when it is still open and unpaid. */
import type Stripe from "stripe";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { requireSetup, validateCheckoutRecoveryAuthority } from "./authority";
import { assertOwnedSession } from "./loss";
import type { SandboxCheckoutCleanupResult, SandboxCheckoutRecoveryAuthority, SandboxCheckoutRecoveryOriginal } from "./contracts";

export async function cleanupOriginalCheckout({ authority, original, stripe }: {
  authority: SandboxCheckoutRecoveryAuthority; original: SandboxCheckoutRecoveryOriginal | null;
  stripe: Pick<Stripe, "accounts" | "customers" | "checkout" | "getApiField">;
}): Promise<SandboxCheckoutCleanupResult> {
  validateCheckoutRecoveryAuthority(authority);
  if (!original) {
    return { status: "unknown", sessionId: null, reason: "no_observed_session" };
  }
  requireSetup(original.actorId === authority.checkout.actorId && original.requestKey === authority.checkout.requestKey
    && original.workspaceId === authority.checkout.target.workspaceId
    && canonical(original.target) === canonical(authority.checkout.target), "cleanup_original");
  requireSetup(stripe.getApiField("version") === authority.apiVersion, "cleanup_api_version");
  const account = await stripe.accounts.retrieve(null);
  requireSetup(account.id === authority.accountId, "cleanup_account");
  const customer = await stripe.customers.retrieve(original.customerId);
  requireSetup(customer.id === original.customerId && !customer.deleted && customer.livemode === false, "cleanup_customer");
  const session = await stripe.checkout.sessions.retrieve(original.sessionId);
  assertOwnedSession({ session, original });
  if (session.status === "expired") {
    return { status: "already_expired", sessionId: original.sessionId, reason: "already_expired" };
  }
  if (session.status !== "open" || session.payment_status !== "unpaid") {
    return { status: "retained", sessionId: original.sessionId, reason: "not_open_unpaid" };
  }
  const expired = await stripe.checkout.sessions.expire(original.sessionId);
  assertOwnedSession({ session: expired, original });
  requireSetup(expired.status === "expired" && expired.payment_status === "unpaid", "cleanup_result");
  return { status: "expired", sessionId: original.sessionId, reason: "owned_open_unpaid_expired" };
}
