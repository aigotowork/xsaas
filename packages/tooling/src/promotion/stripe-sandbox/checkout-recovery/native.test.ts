import Stripe from "stripe";
import { expect, test, vi } from "vitest";
import { prepareOriginalCheckout, type SandboxCheckoutSetupPorts } from "./native";
import { checkoutSetupCommand } from "./authority";
import { dispatchSandboxCheckoutRecovery } from "./overlay";
import type { SandboxCheckoutNativeOriginal, SandboxCheckoutRecoveryAuthority, SandboxCheckoutSetupRecord } from "./contracts";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/saas-server/modules/administration/admin-principal/index.ts", () => ({ isLiveAdmin: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/service.ts", () => ({ startCheckout: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/recovery/store.ts", () => ({ readCheckoutRecoveryState: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/runtime.ts", () => ({ commerceContext: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/commerce/scope.ts", () => ({ stripeScope: vi.fn() }));

function fixture() {
  const authority: SandboxCheckoutRecoveryAuthority = {
    accountId: "acct_1QS3M1LcluBJMvIO", mode: "test", apiVersion: "2026-08-26.dahlia",
    runId: "native-one", capability: "b".repeat(64), staffUserId: "staff_original", checkout: {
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
    customer: "cus_original", integration_identifier: `billing_${original.purchase.id}`
  };
  const transport = vi.fn(async () => new Response(JSON.stringify(remote), { status: 200 }));
  const stripe = new Stripe("sk_test_fake_never_sent", { apiVersion: authority.apiVersion, httpClient: Stripe.createFetchHttpClient(transport), maxNetworkRetries: 0 });
  const state: { record: SandboxCheckoutSetupRecord | null; original: SandboxCheckoutNativeOriginal | null } = { record: null, original: null };
  const order: string[] = [];
  const ports: SandboxCheckoutSetupPorts = {
    authorize: vi.fn(async () => {
      order.push("authorize");
    }),
    readRecord: vi.fn(async () => state.record), readOriginal: vi.fn(async () => state.original),
    attempt: vi.fn(async (value) => {
      expect(state.record).toBeNull();
      order.push("attempt");
      state.record = {
        schemaVersion: 1, phase: "attempted", command: checkoutSetupCommand(authority),
        purchaseId: value.purchase.id, admissionId: value.admissionId, customerId: "cus_original", original: null
      };
    }),
    capture: vi.fn(async (value) => {
      expect(state.record?.phase).toBe("attempted");
      order.push("capture");
      state.record = {
        schemaVersion: 1, phase: "captured", command: checkoutSetupCommand(authority),
        purchaseId: value.purchaseId, admissionId: value.admissionId, customerId: value.customerId, original: value
      };
    }),
    start: vi.fn(async () => {
      state.original = original;
      order.push("native_prepared");
      await stripe.checkout.sessions.create({
        mode: "payment", ui_mode: "hosted_page", success_url: authority.checkout.returnUrl,
        cancel_url: authority.checkout.returnUrl, line_items: [{ price: "price_original", quantity: 1 }], customer: "cus_original",
        client_reference_id: original.purchase.id, integration_identifier: `billing_${original.purchase.id}`
      }, { idempotencyKey: `billing-purchase:${original.purchase.id}` });
      order.push("native_link");
    }),
    assertNoEffects: vi.fn(async () => {
      order.push("no_effects");
    }),
  };
  return { authority, stripe, ports, state, original, transport, order };
}

test("ordinary application requests delegate without constructing Stripe or touching D1", async () => {
  const f = fixture();
  const databaseAccess = vi.fn(() => {
    throw new Error("ordinary_request_must_not_read_database");
  });
  const database = new Proxy({} as D1Database, { get: databaseAccess });
  const stripe = vi.fn(async () => f.stripe);
  const request = new Request("http://127.0.0.1:19000/dashboard/billing/history");
  expect(await dispatchSandboxCheckoutRecovery({ request, authority: f.authority, database, stripe })).toBeNull();
  expect(databaseAccess).not.toHaveBeenCalled();
  expect(stripe).not.toHaveBeenCalled();
  expect(f.transport).not.toHaveBeenCalled();
});

test("orders actual SDK loss after native preparation and durable retention, before association; replay creates nothing", async () => {
  const f = fixture();
  const result = await prepareOriginalCheckout(f);
  expect(result).toMatchObject({ status: "ready", reason: "original_unlinked", original: { sessionId: "cs_original", admissionId: "admission_original" } });
  expect(f.order).toEqual(["authorize", "no_effects", "native_prepared", "attempt", "capture", "no_effects"]);
  expect(f.original.purchase.checkoutSessionId).toBeNull();
  expect(f.original.admissionSessionId).toBeNull();
  expect(await prepareOriginalCheckout(f)).toEqual(result);
  expect(f.ports.start).toHaveBeenCalledTimes(1);
  expect(f.transport).toHaveBeenCalledTimes(1);
});

test("a captured command can read the exact staff-recovered links without clearing them", async () => {
  const f = fixture();
  await prepareOriginalCheckout(f);
  f.original.purchase.checkoutSessionId = "cs_original";
  f.original.admissionSessionId = "cs_original";
  expect(await prepareOriginalCheckout(f)).toMatchObject({ status: "linked", reason: "original_already_linked" });
  expect(f.ports.start).toHaveBeenCalledTimes(1);
  expect(f.original.purchase.checkoutSessionId).toBe("cs_original");
});

test.each(["transport", "capture"])("%s failure retains unknown and blocks repeated create", async (fault) => {
  const f = fixture();
  if (fault === "transport") {
    f.transport.mockRejectedValue(new Error("lost network response"));
  }
  if (fault === "capture") {
    vi.mocked(f.ports.capture).mockRejectedValue(new Error("capture persistence failed"));
  }
  const result = await prepareOriginalCheckout(f);
  expect(result.status).toBe("unknown");
  expect(result.original?.sessionId ?? null).toBe(fault === "capture" ? "cs_original" : null);
  expect(f.state.record?.phase).toBe("attempted");
  expect(await prepareOriginalCheckout(f)).toMatchObject({ status: "unknown", original: null, reason: "no_observed_session" });
  expect(f.ports.start).toHaveBeenCalledTimes(1);
  expect(f.transport).toHaveBeenCalledTimes(1);
});

test("preserves observed descriptor if both capture and follow-up receipt read fail", async () => {
  const f = fixture();
  vi.mocked(f.ports.capture).mockImplementation(async () => {
    vi.mocked(f.ports.readRecord).mockRejectedValue(new Error("receipt unavailable"));
    throw new Error("capture unavailable");
  });
  expect(await prepareOriginalCheckout(f)).toMatchObject({ status: "unknown", original: { sessionId: "cs_original" } });
});

test("refuses unknown original history, stale authorization, conflicting retained links and financial effects", async () => {
  const untracked = fixture();
  untracked.state.original = untracked.original;
  await expect(prepareOriginalCheckout(untracked)).rejects.toThrow("untracked_original");
  expect(untracked.transport).not.toHaveBeenCalled();
  const unauthorized = fixture();
  vi.mocked(unauthorized.ports.authorize).mockRejectedValue(new Error("staff demoted"));
  await expect(prepareOriginalCheckout(unauthorized)).rejects.toThrow("staff demoted");
  expect(unauthorized.ports.start).not.toHaveBeenCalled();
  const conflict = fixture();
  await prepareOriginalCheckout(conflict);
  conflict.original.admissionSessionId = "cs_other";
  await expect(prepareOriginalCheckout(conflict)).rejects.toThrow("unexpected_links");
  const paid = fixture();
  await prepareOriginalCheckout(paid);
  vi.mocked(paid.ports.assertNoEffects).mockRejectedValue(new Error("unexpected_financial_effects"));
  await expect(prepareOriginalCheckout(paid)).rejects.toThrow("unexpected_financial_effects");
  expect(paid.transport).toHaveBeenCalledTimes(1);
});

test.each(["original", "effects"])("retains the captured original as sanitized unknown when final %s read fails", async (fault) => {
  const f = fixture();
  const method = f.stripe.checkout.sessions.create;
  const unchanged = structuredClone(f.original);
  const capture = f.ports.capture;
  const readOriginal = f.ports.readOriginal;
  const assertNoEffects = f.ports.assertNoEffects;
  const failure = new Error("final " + fault + " read failed: " + f.authority.capability);
  f.ports.capture = vi.fn(async (value) => {
    await capture(value);
    if (fault === "original") {
      f.ports.readOriginal = vi.fn(async () => {
        throw failure;
      });
    } else {
      f.ports.assertNoEffects = vi.fn(async () => {
        throw failure;
      });
    }
  });
  const result = await prepareOriginalCheckout(f);
  expect(f.state.record?.phase).toBe("captured");
  expect(result).toEqual({
    status: "unknown", reason: "setup_incomplete", purchaseId: f.original.purchase.id,
    original: {
      purchaseId: f.original.purchase.id, sessionId: "cs_original", target: f.authority.checkout.target,
      admissionId: f.original.admissionId, customerId: "cus_original", actorId: f.authority.checkout.actorId,
      workspaceId: f.authority.checkout.target.workspaceId, requestKey: f.authority.checkout.requestKey
    }
  });
  expect(result.original).toEqual(f.state.record?.original);
  expect(JSON.stringify(result)).not.toContain(f.authority.capability);
  expect(f.stripe.checkout.sessions.create).toBe(method);
  expect(f.original).toEqual(unchanged);
  expect(f.order).not.toContain("native_link");
  expect(f.ports.capture).toHaveBeenCalledTimes(1);
  expect(f.transport).toHaveBeenCalledTimes(1);
  // A continuing verification failure stays fail-closed; it cannot re-enter native Checkout.
  await expect(prepareOriginalCheckout(f)).rejects.toThrow(failure.message);
  f.ports.readOriginal = readOriginal;
  f.ports.assertNoEffects = assertNoEffects;
  expect(await prepareOriginalCheckout(f)).toMatchObject({ status: "ready", original: result.original });
  expect(f.ports.start).toHaveBeenCalledTimes(1);
  expect(f.transport).toHaveBeenCalledTimes(1);
  expect(f.stripe.checkout.sessions.create).toBe(method);
  expect(f.original).toEqual(unchanged);
});
