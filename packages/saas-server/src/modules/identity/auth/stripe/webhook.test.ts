/** @aiPurpose Verify the pinned native Stripe plugin's signed ingress and absence of identity-owned billing state. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { betterAuth } from "better-auth";
import Stripe from "stripe";

import { SITE_URL } from "@xsaas/app/config/constants.ts";
import stripeEvents from "@xsaas/saas-server/modules/billing/policy/stripe-webhook-events.json";
import { createStripeWebhookPlugin, handleAuthStripeWebhook, type StripeWebhookPlugin } from "./webhook";

vi.mock("server-only", () => ({}));

const WEBHOOK_SECRET = "whsec_isolated_native_plugin_test";
const WEBHOOK_URL = new URL("/api/auth/stripe/webhook", SITE_URL);
const stripe = new Stripe("sk_test_isolated_native_plugin", { httpClient: Stripe.createFetchHttpClient() });
const onEvent = vi.fn<(event: Stripe.Event) => Promise<void>>();

function createAuthority() {
  const plugin = createStripeWebhookPlugin({ stripeClient: stripe, stripeWebhookSecret: WEBHOOK_SECRET, onEvent });
  return { auth: composeAuth({ stripeWebhookPlugin: plugin }), plugin };
}

function composeAuth({ stripeWebhookPlugin }: { stripeWebhookPlugin: StripeWebhookPlugin }) {
  return betterAuth({
    baseURL: SITE_URL,
    basePath: "/api/auth",
    secret: "isolated-native-stripe-plugin-test-secret",
    emailAndPassword: { enabled: true },
    rateLimit: { enabled: false },
    logger: { disabled: true },
    plugins: [stripeWebhookPlugin],
  });
}

async function signedRequest({ event, secret = WEBHOOK_SECRET, timestamp }: { event: unknown; secret?: string; timestamp?: number }): Promise<Parameters<typeof handleAuthStripeWebhook>[0]["request"]> {
  const payload = JSON.stringify(event, null, 2);
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({
    payload, secret, timestamp, cryptoProvider: Stripe.createSubtleCryptoProvider(),
  });
  return new Request(WEBHOOK_URL, { method: "POST", headers: { "stripe-signature": signature }, body: payload });
}

describe("Better Auth Stripe event ownership", () => {
  beforeEach(() => {
    onEvent.mockReset().mockResolvedValue(undefined);
  });

  test("registers only the native webhook and contributes no user Customer or subscription schema", async () => {
    const { auth, plugin } = createAuthority();
    expect(Object.keys(plugin.endpoints)).toEqual(["stripeWebhook"]);
    expect(plugin).not.toHaveProperty("schema");
    expect(plugin).not.toHaveProperty("init");
    const context = await auth.$context;
    expect(context.tables).not.toHaveProperty("subscription");
    expect(context.tables.user?.fields).not.toHaveProperty("stripeCustomerId");
  });

  test.each([...new Set([...stripeEvents.subscription, ...stripeEvents.commerce])])("hands signed %s to the canonical dispatcher without subscription storage", async (type) => {
    const { auth } = createAuthority();
    const event = { id: "evt_native_ingress", type, data: { object: { id: "provider_object", mode: "subscription", metadata: { referenceId: "workspace_owned" } } } };
    const response = await auth.handler(await signedRequest({ event }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
    expect(onEvent).toHaveBeenCalledExactlyOnceWith(event);
  });

  test("refuses a signature from another endpoint secret before billing dispatch", async () => {
    const { auth } = createAuthority();
    const response = await auth.handler(await signedRequest({ event: { id: "evt_wrong_secret", type: "invoice.paid" }, secret: "whsec_another_endpoint" }));
    expect(response.status).toBe(400);
    expect(onEvent).not.toHaveBeenCalled();
  });

  test("refuses an unsigned delivery before billing dispatch", async () => {
    const { auth } = createAuthority();
    const response = await auth.handler(new Request(WEBHOOK_URL, { method: "POST", body: "{}" }));
    expect(response.status).toBe(400);
    expect(onEvent).not.toHaveBeenCalled();
  });

  test("refuses an old signed body outside Stripe's default tolerance", async () => {
    const { auth } = createAuthority();
    const response = await auth.handler(await signedRequest({
      event: { id: "evt_old_body", type: "invoice.paid" },
      timestamp: Math.floor(Date.now() / 1000) - stripe.webhooks.DEFAULT_TOLERANCE - 1,
    }));
    expect(response.status).toBe(400);
    expect(onEvent).not.toHaveBeenCalled();
  });

  test("does not provision a Customer when an identity signs up", async () => {
    const { auth } = createAuthority();
    const createCustomer = vi.spyOn(stripe.customers, "create").mockRejectedValue(new Error("Unexpected Customer creation"));
    try {
      const response = await auth.handler(new Request(new URL("/api/auth/sign-up/email", SITE_URL), {
        method: "POST",
        headers: { "Content-Type": "application/json", Origin: new URL(SITE_URL).origin },
        body: JSON.stringify({ email: "native-plugin@example.com", password: "isolated-password-123", name: "Workspace Member" }),
      }));
      expect(response.status).toBe(200);
      expect(createCustomer).not.toHaveBeenCalled();
      expect(onEvent).not.toHaveBeenCalled();
    } finally {
      createCustomer.mockRestore();
    }
  });

  test("the retained webhook URL preserves signed bytes through the native auth ingress", async () => {
    const event = { id: "evt_existing_endpoint", type: "invoice.paid", data: { object: { id: "in_original" } } };
    const signed = await signedRequest({ event });
    const response = await handleAuthStripeWebhook({
      request: new Request(new URL("/api/stripe/webhook?ignored=transport", SITE_URL), signed),
      createAuth: composeAuth, stripeClient: stripe, stripeWebhookSecret: WEBHOOK_SECRET, onEvent,
    });
    expect(response.status).toBe(200);
    expect(onEvent).toHaveBeenCalledExactlyOnceWith(event);
  });

  test("propagates the original intake failure and accepts its successful redelivery", async () => {
    const failure = new Error("durable_payment_intake_unavailable");
    onEvent.mockRejectedValueOnce(failure);
    const delivery = { event: { id: "evt_retry", type: "invoice.paid", data: { object: { id: "in_retry" } } }, timestamp: Math.floor(Date.now() / 1000) };
    const request = await signedRequest(delivery);
    const dependencies = { createAuth: composeAuth, stripeClient: stripe, stripeWebhookSecret: WEBHOOK_SECRET, onEvent };
    await expect(handleAuthStripeWebhook({ ...dependencies, request: await signedRequest(delivery) })).rejects.toBe(failure);
    const response = await handleAuthStripeWebhook({ ...dependencies, request });
    expect(response.status).toBe(200);
    expect(onEvent).toHaveBeenCalledTimes(2);
    expect(onEvent.mock.calls[0][0]).toEqual(onEvent.mock.calls[1][0]);
  });

  test("signature failures remain native refusals instead of reaching the billing dispatcher", async () => {
    const response = await handleAuthStripeWebhook({
      request: await signedRequest({ event: { id: "evt_refused", type: "invoice.paid" }, secret: "whsec_wrong_bridge_secret" }),
      createAuth: composeAuth, stripeClient: stripe, stripeWebhookSecret: WEBHOOK_SECRET, onEvent,
    });
    expect(response.status).toBe(400);
    expect(onEvent).not.toHaveBeenCalled();
  });
});
