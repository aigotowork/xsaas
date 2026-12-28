import Stripe from "stripe";
import { expect, test, vi } from "vitest";
import { cleanupOriginalCheckout } from "./cleanup";
import type { SandboxCheckoutRecoveryAuthority, SandboxCheckoutRecoveryOriginal } from "./contracts";

function fixture() {
  const authority: SandboxCheckoutRecoveryAuthority = {
    accountId: "acct_1QS3M1LcluBJMvIO", mode: "test", apiVersion: "2026-08-26.dahlia",
    runId: "cleanup-one", capability: "b".repeat(64), staffUserId: "staff_original", checkout: {
      actorId: "buyer_original",
      requestKey: "buyer_checkout", target: { workspaceId: "workspace_original" }, productRef: { id: "product_original", revision: 1 },
      quantity: 1, returnUrl: "http://127.0.0.1:19000/billing"
    }
  };
  const original: SandboxCheckoutRecoveryOriginal = {
    purchaseId: "purchase_original", target: authority.checkout.target, sessionId: "cs_original",
    admissionId: "admission_original", customerId: "cus_original", actorId: authority.checkout.actorId,
    workspaceId: authority.checkout.target.workspaceId, requestKey: authority.checkout.requestKey
  };
  const objects = {
    account: { id: authority.accountId }, customer: { id: "cus_original", object: "customer", livemode: false },
    session: {
      id: "cs_original", object: "checkout.session", livemode: false, client_reference_id: original.purchaseId,
      customer: "cus_original", integration_identifier: `billing_${original.purchaseId}`, status: "open", payment_status: "unpaid"
    }
  };
  const requests: string[] = [];
  const transport = vi.fn(async (url: RequestInfo | URL) => {
    const path = new URL(url.toString()).pathname;
    requests.push(path);
    if (path === "/v1/account") {
      return new Response(JSON.stringify(objects.account));
    }
    if (path === "/v1/customers/cus_original") {
      return new Response(JSON.stringify(objects.customer));
    }
    if (path === "/v1/checkout/sessions/cs_original") {
      return new Response(JSON.stringify(objects.session));
    }
    if (path === "/v1/checkout/sessions/cs_original/expire") {
      return new Response(JSON.stringify({ ...objects.session, status: "expired" }));
    }
    throw new Error("unexpected_fake_provider_path:" + path);
  });
  const stripe = new Stripe("sk_test_fake_never_sent", { apiVersion: authority.apiVersion, httpClient: Stripe.createFetchHttpClient(transport), maxNetworkRetries: 0 });
  return { authority, original, objects, stripe, transport, requests };
}

test("expires only the retained open unpaid original and keeps exact cleanup evidence", async () => {
  const f = fixture();
  expect(await cleanupOriginalCheckout(f)).toEqual({ status: "expired", reason: "owned_open_unpaid_expired", sessionId: "cs_original" });
  expect(f.requests).toEqual(["/v1/account", "/v1/customers/cus_original", "/v1/checkout/sessions/cs_original", "/v1/checkout/sessions/cs_original/expire"]);
});

test.each(["account", "customer_mode", "session_mode", "client_ref", "customer", "integration", "session_id"])("refuses %s mismatch before expiration", async (fault) => {
  const f = fixture();
  if (fault === "account") {
    f.objects.account.id = "acct_other";
  }
  if (fault === "customer_mode") {
    f.objects.customer.livemode = true;
  }
  if (fault === "session_mode") {
    f.objects.session.livemode = true;
  }
  if (fault === "client_ref") {
    f.objects.session.client_reference_id = "purchase_other";
  }
  if (fault === "customer") {
    f.objects.session.customer = "cus_other";
  }
  if (fault === "integration") {
    f.objects.session.integration_identifier = "billing_other";
  }
  if (fault === "session_id") {
    f.objects.session.id = "cs_other";
  }
  await expect(cleanupOriginalCheckout(f)).rejects.toThrow();
  expect(f.requests.some((path) => path.endsWith("/expire"))).toBe(false);
});

test.each([["expired", "unpaid", "already_expired"], ["complete", "paid", "retained"], ["open", "paid", "retained"], ["complete", "unpaid", "retained"]])(
  "retains closed/paid Session %s/%s", async (status, payment, expected) => {
    const f = fixture();
    f.objects.session.status = status;
    f.objects.session.payment_status = payment;
    expect(await cleanupOriginalCheckout(f)).toMatchObject({ status: expected, sessionId: "cs_original" });
    expect(f.requests.some((path) => path.endsWith("/expire"))).toBe(false);
  });

test("no observed Session means unknown with no provider request or absence claim", async () => {
  const f = fixture();
  expect(await cleanupOriginalCheckout({ ...f, original: null })).toEqual({ status: "unknown", reason: "no_observed_session", sessionId: null });
  expect(f.transport).not.toHaveBeenCalled();
});
