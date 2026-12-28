/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Bind signed native Better Auth ingress to real D1 workspace reconciliation and retry ownership. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import Stripe from "stripe";

import { SITE_URL } from "@xsaas/app/config/constants.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { teamTable } from "@xsaas/app/db/schema.ts";
import { POST } from "@xsaas/saas-server/runtime/http/webhooks/stripe.ts";
import { createApplicationAuth, createApplicationStripeWebhookAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { handleApplicationStripeEvent } from "@xsaas/saas-server/composition/billing/stripe.ts";

const { getStripe, throttle, captcha } = vi.hoisted(() => ({ getStripe: vi.fn(), throttle: vi.fn(), captcha: vi.fn() }));
vi.mock("@xsaas/saas-server/modules/billing/stripe.ts", () => ({ getStripe }));
vi.mock("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-cloudflare/runtime/with-rate-limit.ts")>(), consumeRateLimit: throttle,
}));
vi.mock("@xsaas/saas-cloudflare/runtime/validate-captcha.ts", () => ({ validateTurnstileToken: captcha }));

const WEBHOOK_SECRET = "whsec_native_workspace_integration";

beforeEach(() => {
  vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_native_workspace_integration");
  vi.stubEnv("STRIPE_WEBHOOK_SECRET", WEBHOOK_SECRET);
  vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_native_workspace_integration");
  throttle.mockReset().mockRejectedValue(new Error("Webhook reached a user throttle"));
  captcha.mockReset().mockRejectedValue(new Error("Webhook reached user CAPTCHA admission"));
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
  getStripe.mockReset();
});

test.each(["/api/stripe/webhook", "/api/auth/stripe/webhook"])("%s reconciles only the Customer's workspace through native signed ingress", async (path) => {
  const fixture = await createFixture();
  const response = await POST({
    request: await signedRequest({ path, stripe: fixture.stripe, subscriptionId: fixture.subscriptionId }),
    createAuth: createApplicationStripeWebhookAuth,
    dispatch: fixture.dispatch,
  });
  expect(response.status).toBe(200);
  expect(fixture.dispatch).toHaveBeenCalledOnce();
  expect(fixture.provider).toHaveBeenCalledOnce();
  expect(throttle).not.toHaveBeenCalled();
  expect(captcha).not.toHaveBeenCalled();
  expect(await getDB().query.teamTable.findFirst({ where: { id: fixture.payer.id } })).toMatchObject({
    stripeCustomerId: fixture.payer.stripeCustomerId, stripeSubscriptionId: fixture.subscriptionId, subscriptionStatus: "past_due",
  });
  expect(await getDB().query.teamTable.findFirst({ where: { id: fixture.other.id } })).toMatchObject({
    stripeCustomerId: fixture.other.stripeCustomerId, subscriptionStatus: "active",
  });
  const tables = await getDB().$client.prepare("SELECT name FROM sqlite_master WHERE type = 'table' AND name = 'subscription'").all();
  expect(tables.results).toEqual([]);
});

test("ordinary application auth contributes no Stripe plugin or per-user Customer field", async () => {
  const auth = createApplicationAuth();
  expect(auth.options.plugins?.some((plugin) => plugin.id === "stripe")).toBe(false);
  const context = await auth.$context;
  expect(context.tables.user.fields).not.toHaveProperty("stripeCustomerId");
  expect(context.tables).not.toHaveProperty("subscription");
  expect(getStripe).not.toHaveBeenCalled();
});

test("failed provider reconciliation returns 500 and the same signed event succeeds on redelivery", async () => {
  const fixture = await createFixture();
  fixture.state.unavailable = true;
  const delivery = { path: "/api/auth/stripe/webhook", stripe: fixture.stripe, subscriptionId: fixture.subscriptionId, timestamp: Math.floor(Date.now() / 1000) };
  const request = await signedRequest(delivery);
  const dependencies = { createAuth: createApplicationStripeWebhookAuth, dispatch: fixture.dispatch };
  expect((await POST({ ...dependencies, request: await signedRequest(delivery) })).status).toBe(500);
  expect(await getDB().query.teamTable.findFirst({ where: { id: fixture.payer.id } })).toMatchObject({ subscriptionStatus: "active" });
  fixture.state.unavailable = false;
  expect((await POST({ ...dependencies, request })).status).toBe(200);
  expect(await getDB().query.teamTable.findFirst({ where: { id: fixture.payer.id } })).toMatchObject({ subscriptionStatus: "past_due" });
  expect(fixture.dispatch).toHaveBeenCalledTimes(2);
  expect(fixture.dispatch.mock.calls[0][0]).toEqual(fixture.dispatch.mock.calls[1][0]);
});

async function createFixture() {
  const db = getDB();
  const key = crypto.randomUUID();
  const subscriptionId = `sub_native_${key}`;
  const [payer, other] = await db.insert(teamTable).values([
    { name: "Paying workspace", slug: `native-payer-${key}`, stripeCustomerId: `cus_payer_${key}`, stripeSubscriptionId: subscriptionId, subscriptionStatus: "active" },
    { name: "Other workspace", slug: `native-other-${key}`, stripeCustomerId: `cus_other_${key}`, subscriptionStatus: "active" },
  ]).returning();
  const state = { unavailable: false };
  const provider = vi.fn<typeof fetch>().mockImplementation(async (input) => {
    if (!String(input).endsWith(`/v1/subscriptions/${subscriptionId}`)) {
      throw new Error("Unexpected provider operation");
    }
    if (state.unavailable) {
      return new Response(JSON.stringify({ error: { type: "api_error", message: "Isolated provider unavailable" } }), { status: 503 });
    }
    return new Response(JSON.stringify({
      id: subscriptionId, object: "subscription", status: "past_due", customer: payer.stripeCustomerId,
      // Stale metadata cannot move an existing Customer's billing state to another workspace.
      metadata: { teamId: other.id }, cancel_at_period_end: false, items: { object: "list", data: [] },
    }), { headers: { "Content-Type": "application/json" } });
  });
  const stripe = new Stripe("sk_test_native_workspace_integration", { maxNetworkRetries: 0, httpClient: Stripe.createFetchHttpClient(provider) });
  getStripe.mockResolvedValue(stripe);
  return { payer, other, subscriptionId, stripe, state, provider, dispatch: vi.fn(handleApplicationStripeEvent) };
}

async function signedRequest({ path, stripe, subscriptionId, timestamp }: { path: string; stripe: Stripe; subscriptionId: string; timestamp?: number }): Promise<Parameters<typeof POST>[0]["request"]> {
  const payload = JSON.stringify({ id: `evt_${subscriptionId}`, object: "event", type: "customer.subscription.updated", data: { object: { object: "subscription", id: subscriptionId } } }, null, 2);
  const signature = await stripe.webhooks.generateTestHeaderStringAsync({ payload, secret: WEBHOOK_SECRET, timestamp, cryptoProvider: Stripe.createSubtleCryptoProvider() });
  return new Request(new URL(path, SITE_URL), { method: "POST", headers: { "stripe-signature": signature }, body: payload });
}
