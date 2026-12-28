import Stripe from "stripe";
import { expect, test, vi } from "vitest";
import { loseOriginalCheckoutResult } from "./loss";
import type { SandboxCheckoutNativeOriginal, SandboxCheckoutRecoveryAuthority } from "./contracts";

function fixture() {
  const authority: SandboxCheckoutRecoveryAuthority = {
    accountId: "acct_1QS3M1LcluBJMvIO", mode: "test", apiVersion: "2026-08-26.dahlia",
    runId: "loss-one", capability: "b".repeat(64), staffUserId: "staff_original", checkout: {
      actorId: "buyer_original",
      requestKey: "buyer_checkout", target: { workspaceId: "workspace_original" }, productRef: { id: "product_original", revision: 1 },
      quantity: 1, returnUrl: "http://127.0.0.1:19000/billing"
    }
  };
  const original: SandboxCheckoutNativeOriginal = {
    admissionId: "admission_original", admissionSessionId: null,
    purchase: {
      id: "purchase_original", ...authority.checkout, createdAt: Date.now(), status: "pending", checkoutSessionId: null, checkoutUrl: null,
      customerId: "cus_original", subscriptionId: null, subscriptionItemId: null, cancelAt: null,
      binding: {
        provider: "stripe", accountId: authority.accountId, mode: "test", productRef: authority.checkout.productRef,
        productId: "prod_original", priceId: "price_original", verifiedPrice: { amountMinor: 1000, currency: "usd" }
      }
    }
  };
  const remote = {
    id: "cs_original", object: "checkout.session", livemode: false, status: "open", payment_status: "unpaid", client_reference_id: original.purchase.id,
    customer: "cus_original", integration_identifier: `billing_${original.purchase.id}`, url: "https://checkout.stripe.test/original"
  };
  const transport = vi.fn(async () => new Response(JSON.stringify(remote), { status: 200 }));
  const stripe = new Stripe("sk_test_fake_never_sent", { apiVersion: authority.apiVersion, httpClient: Stripe.createFetchHttpClient(transport), maxNetworkRetries: 0 });
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment", ui_mode: "hosted_page", success_url: authority.checkout.returnUrl,
    cancel_url: authority.checkout.returnUrl, line_items: [{ price: "price_original", quantity: 1 }], customer: "cus_original",
    client_reference_id: original.purchase.id, integration_identifier: `billing_${original.purchase.id}`
  };
  const options = { idempotencyKey: `billing-purchase:${original.purchase.id}` };
  const attempt = vi.fn(async () => { });
  const capture = vi.fn(async () => { });
  const readOriginal = async () => original;
  return { authority, original, remote, stripe, params, options, transport, attempt, capture, readOriginal };
}

test("retains one exact native Session and throws before the caller can associate it; restores SDK method", async () => {
  const f = fixture();
  const method = f.stripe.checkout.sessions.create;
  const order: string[] = [];
  const result = await loseOriginalCheckoutResult({
    ...f, attempt: async () => {
      order.push("attempt");
    },
    capture: async () => {
      order.push("capture");
    }, start: async () => {
      await f.stripe.checkout.sessions.create(f.params, f.options);
      order.push("association");
    }
  });
  expect(result).toMatchObject({
    lost: true, observed: {
      purchaseId: f.original.purchase.id, sessionId: f.remote.id,
      admissionId: f.original.admissionId, customerId: "cus_original", actorId: f.authority.checkout.actorId, requestKey: f.authority.checkout.requestKey
    }
  });
  expect(order).toEqual(["attempt", "capture"]);
  expect(f.transport).toHaveBeenCalledTimes(1);
  expect(f.stripe.checkout.sessions.create).toBe(method);
});

test.each(["wrong_key", "wrong_purchase", "account", "mode", "customer", "actor", "quantity", "linked"])("refuses %s before provider create", async (fault) => {
  const f = fixture();
  if (fault === "wrong_key") {
    f.options.idempotencyKey = "billing-purchase:other";
  }
  if (fault === "wrong_purchase") {
    f.params.client_reference_id = "purchase_other";
  }
  if (fault === "account") {
    f.original.purchase.binding.accountId = "acct_other";
  }
  if (fault === "mode") {
    f.original.purchase.binding.mode = "live";
  }
  if (fault === "customer") {
    f.params.customer = "cus_other";
  }
  if (fault === "actor") {
    f.original.purchase.actorId = "buyer_other";
  }
  if (fault === "quantity") {
    f.original.purchase.quantity = 2;
  }
  if (fault === "linked") {
    f.original.admissionSessionId = "cs_other";
  }
  const method = f.stripe.checkout.sessions.create;
  expect(await loseOriginalCheckoutResult({ ...f, start: () => f.stripe.checkout.sessions.create(f.params, f.options) })).toEqual({ lost: false, observed: null });
  expect(f.transport).not.toHaveBeenCalled();
  expect(f.stripe.checkout.sessions.create).toBe(method);
});

test("forwards unrelated creates with unchanged receiver, parameters, options and result", async () => {
  const f = fixture();
  const params = { ...f.params, client_reference_id: "unrelated" };
  const options = { idempotencyKey: "unrelated-key" };
  const forward = vi.spyOn(f.stripe.checkout.sessions, "create");
  let returned: Stripe.Checkout.Session | undefined;
  expect(await loseOriginalCheckoutResult({
    ...f, start: async () => {
      returned = await f.stripe.checkout.sessions.create(params, options);
    }
  }))
    .toEqual({ lost: false, observed: null });
  expect(returned?.id).toBe(f.remote.id);
  expect(forward).toHaveBeenCalledWith(params, options);
  expect(forward.mock.contexts[0]).toBe(f.stripe.checkout.sessions);
  expect(f.attempt).not.toHaveBeenCalled();
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.stripe.checkout.sessions.create).toBe(forward);
});

test.each(["attempt", "transport", "capture", "start"])("restores adapter on %s failure and retains any observed Session", async (fault) => {
  const f = fixture();
  const method = f.stripe.checkout.sessions.create;
  if (fault === "attempt") {
    f.attempt.mockRejectedValue(new Error("write failed"));
  }
  if (fault === "transport") {
    f.transport.mockRejectedValue(new Error("network failed"));
  }
  if (fault === "capture") {
    f.capture.mockRejectedValue(new Error("capture failed"));
  }
  const result = await loseOriginalCheckoutResult({
    ...f, start: async () => {
      if (fault === "start") {
        throw new Error("native failed");
      }
      await f.stripe.checkout.sessions.create(f.params, f.options);
    }
  });
  expect(result.lost).toBe(false);
  expect(result.observed?.sessionId ?? null).toBe(fault === "capture" ? f.remote.id : null);
  expect(f.stripe.checkout.sessions.create).toBe(method);
});

test("blocks a nested setup and a second owned create even when the native caller catches the fault", async () => {
  const f = fixture();
  await loseOriginalCheckoutResult({
    ...f, start: async () => {
      await expect(loseOriginalCheckoutResult({ ...f, start: async () => { } })).rejects.toThrow("setup_busy");
      await expect(f.stripe.checkout.sessions.create(f.params, f.options)).rejects.toThrow("result_lost");
      await expect(f.stripe.checkout.sessions.create(f.params, f.options)).rejects.toThrow("duplicate_create");
    }
  });
  expect(f.transport).toHaveBeenCalledTimes(1);
});


test.each(["paid", "expired"])("retains observed %s Session without claiming ready capture", async (fault) => {
  const f = fixture();
  if (fault === "paid") {
    f.remote.payment_status = "paid";
  } else {
    f.remote.status = "expired";
  }
  expect(await loseOriginalCheckoutResult({ ...f, start: () => f.stripe.checkout.sessions.create(f.params, f.options) }))
    .toMatchObject({ lost: false, observed: { sessionId: "cs_original" } });
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.transport).toHaveBeenCalledTimes(1);
});

test("forwards a nonnative Session unchanged without consulting a failed original lookup", async () => {
  const f = fixture();
  const readOriginal = vi.fn(async () => {
    throw new Error("original read unavailable");
  });
  const params: Stripe.Checkout.SessionCreateParams = {
    mode: "payment", client_reference_id: "unrelated_reference",
    line_items: [{ price: "price_unrelated", quantity: 2 }], success_url: "https://example.test/unrelated"
  };
  const options = { idempotencyKey: "unrelated-key" };
  const forward = vi.spyOn(f.stripe.checkout.sessions, "create");
  let returned: Stripe.Checkout.Session | undefined;
  expect(await loseOriginalCheckoutResult({
    ...f, readOriginal, start: async () => {
      returned = await f.stripe.checkout.sessions.create(params, options);
    }
  })).toEqual({ lost: false, observed: null });
  expect(readOriginal).not.toHaveBeenCalled();
  expect(f.transport).toHaveBeenCalledTimes(1);
  expect(returned?.id).toBe(f.remote.id);
  expect(forward).toHaveBeenCalledWith(params, options);
  expect(forward.mock.contexts[0]).toBe(f.stripe.checkout.sessions);
  expect(f.attempt).not.toHaveBeenCalled();
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.stripe.checkout.sessions.create).toBe(forward);
});

test("requires original verification for native-marked creates and restores SDK after a lookup failure", async () => {
  const f = fixture();
  const readOriginal = vi.fn(async () => {
    throw new Error("native original unavailable");
  });
  const method = f.stripe.checkout.sessions.create;
  expect(await loseOriginalCheckoutResult({
    ...f, readOriginal,
    start: () => f.stripe.checkout.sessions.create(f.params, f.options)
  })).toEqual({ lost: false, observed: null });
  expect(readOriginal).toHaveBeenCalledTimes(1);
  expect(f.transport).not.toHaveBeenCalled();
  expect(f.attempt).not.toHaveBeenCalled();
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.stripe.checkout.sessions.create).toBe(method);
});

test("delegates another native purchase after resolving the original without reserving an owned attempt", async () => {
  const f = fixture();
  const params = { ...f.params, client_reference_id: "purchase_another", integration_identifier: "billing_purchase_another" };
  const options = { idempotencyKey: "billing-purchase:purchase_another" };
  const readOriginal = vi.fn(f.readOriginal);
  const method = f.stripe.checkout.sessions.create;
  let returned: Stripe.Checkout.Session | undefined;
  expect(await loseOriginalCheckoutResult({
    ...f, readOriginal, start: async () => {
      returned = await f.stripe.checkout.sessions.create(params, options);
    }
  })).toEqual({ lost: false, observed: null });
  expect(returned?.id).toBe(f.remote.id);
  expect(readOriginal).toHaveBeenCalledTimes(1);
  expect(f.transport).toHaveBeenCalledTimes(1);
  expect(f.attempt).not.toHaveBeenCalled();
  expect(f.capture).not.toHaveBeenCalled();
  expect(f.stripe.checkout.sessions.create).toBe(method);
});
