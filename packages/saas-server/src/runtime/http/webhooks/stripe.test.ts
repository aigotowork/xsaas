/** @aiPurpose Verify webhook signature, trace outcomes and downstream commerce dispatch failures. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import type Stripe from "stripe";
import { betterAuth } from "better-auth";

import { SITE_URL } from "@xsaas/app/config/constants.ts";
import type { StripeWebhookPlugin } from "@xsaas/saas-server/modules/identity/auth/stripe/webhook.ts";
import { handleStripeEvent, STRIPE_EVENT_RESULT } from "@xsaas/saas-server/modules/billing/subscriptions/webhook.ts";
import type { TeamSubscriptionEffects } from "@xsaas/saas-server/modules/billing/subscriptions/contracts.ts";

const WEBHOOK_SPAN_NAME = "app.stripe.webhook";
const EVENT_TYPE_ATTRIBUTE = "app.stripe.event_type";
const OUTCOME_ATTRIBUTE = "app.stripe.outcome";
const HANDLED_EVENT_TYPE = "customer.subscription.updated";
const UNHANDLED_EVENT_TYPE = "charge.succeeded";

const {
  commerceMock,
  enqueueTeamSessionsRefreshMock,
  createSchedulerMock,
  constructEventMock,
  enteredSpans,
  reconcileMock,
  recordSpanExceptionMock,
  retrieveSubscriptionMock,
  spanAttributes,
} = vi.hoisted(() => ({
  commerceMock: vi.fn(),
  enqueueTeamSessionsRefreshMock: vi.fn(),
  createSchedulerMock: vi.fn(),
  constructEventMock: vi.fn(),
  enteredSpans: [] as string[],
  reconcileMock: vi.fn(),
  recordSpanExceptionMock: vi.fn(),
  retrieveSubscriptionMock: vi.fn(),
  spanAttributes: new Map<string, unknown>(),
}));

vi.mock("server-only", () => ({}));

vi.mock("@xsaas/saas-cloudflare/runtime/trace.ts", () => ({
  recordSpanException: recordSpanExceptionMock,
  withSpan: ({ name, run }: { name: string; run: (span: unknown) => Promise<unknown> }) => {
    enteredSpans.push(name);

    return run({
      isTraced: true,
      setAttribute: (key: string, value: unknown) => {
        spanAttributes.set(key, value);
      },
      setAttributes: (values: Record<string, unknown>) => {
        for (const [key, value] of Object.entries(values)) {
          spanAttributes.set(key, value);
        }
      },
    });
  },
}));

vi.mock("@xsaas/saas-server/composition/billing/application.ts", () => ({
  requireApplicationBilling: () => ({ getProvider: vi.fn(async () => ({
    subscriptions: { retrieve: retrieveSubscriptionMock },
    webhooks: { constructEventAsync: constructEventMock },
  })) }),
}));

const { POST } = await import("./stripe");

const effects: TeamSubscriptionEffects = {
  enqueueTeamSessionsRefresh: (teamId) => createSchedulerMock().enqueueTeamSessionsRefresh(teamId),
};
const dispatch = vi.fn(({ event }: { event: Stripe.Event }) => handleStripeEvent({
  event, effects, handleCommerceStripeEvent: commerceMock,
  getProvider: async () => ({ subscriptions: { retrieve: retrieveSubscriptionMock } }),
  subscriptions: { reconcileTeamFromSubscription: reconcileMock },
}));

function createAuth({ stripeWebhookPlugin }: { stripeWebhookPlugin: StripeWebhookPlugin }) {
  return betterAuth({
    baseURL: SITE_URL, basePath: "/api/auth", secret: "native-stripe-http-test-secret-at-least-32-characters",
    plugins: [stripeWebhookPlugin], rateLimit: { enabled: false }, logger: { disabled: true },
  });
}

describe("Stripe webhook span", () => {
  beforeEach(() => {
    commerceMock.mockReset().mockResolvedValue(undefined);
    enqueueTeamSessionsRefreshMock.mockReset().mockResolvedValue(undefined);
    createSchedulerMock.mockReset().mockReturnValue({ enqueueTeamSessionsRefresh: enqueueTeamSessionsRefreshMock });
    vi.stubEnv("STRIPE_SECRET_KEY", "sk_test_unit");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "whsec_unit");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "pk_test_unit");
    vi.spyOn(console, "error").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.mocked(console.error).mockRestore();
    vi.clearAllMocks();
    enteredSpans.length = 0;
    spanAttributes.clear();
  });

  test("the official plugin verifies unchanged raw bytes before dispatching the original event", async () => {
    const event = { id: "evt_original", type: "invoice.paid", data: { object: { object: "invoice", id: "in_1" } } };
    const body = '  {\n "id": "evt_original", "type": "invoice.paid",\n "data": { "object": { "object": "invoice", "id": "in_1" } }\n}\n';
    constructEventMock.mockImplementationOnce(async () => {
      expect(dispatch).not.toHaveBeenCalled();
      return event;
    });

    const response = await POST({ request: new Request("https://example.com/api/stripe/webhook", {
      method: "POST",
      body,
      headers: { "stripe-signature": "t=1,v1=unit" },
    }), dispatch, createAuth });

    expect(response.status).toBe(200);
    expect(constructEventMock).toHaveBeenCalledOnce();
    expect(constructEventMock).toHaveBeenCalledWith(body, "t=1,v1=unit", "whsec_unit");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(dispatch).toHaveBeenCalledOnce();
    expect(dispatch.mock.calls[0]?.[0].event).toBe(event);
    expect(commerceMock.mock.calls[0]?.[0].event).toBe(event);
    expect(constructEventMock.mock.invocationCallOrder[0]).toBeLessThan(dispatch.mock.invocationCallOrder[0]);
  });

  test("tags a reconciled subscription event as ok", async () => {
    constructEventMock.mockResolvedValue(buildEvent(HANDLED_EVENT_TYPE));
    retrieveSubscriptionMock.mockResolvedValue({ id: "sub_1" });

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(200);
    expect(reconcileMock).toHaveBeenCalledOnce();
    expect(enteredSpans).toEqual([WEBHOOK_SPAN_NAME]);
    expect(Object.fromEntries(spanAttributes)).toEqual({
      [EVENT_TYPE_ATTRIBUTE]: HANDLED_EVENT_TYPE,
      [OUTCOME_ATTRIBUTE]: STRIPE_EVENT_RESULT.OK,
    });
  });

  test("tags an event type with no handler branch as ignored", async () => {
    constructEventMock.mockResolvedValue(buildEvent(UNHANDLED_EVENT_TYPE));

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(200);
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(STRIPE_EVENT_RESULT.IGNORED);
  });

  test("tags a handled event with no subscription", async () => {
    constructEventMock.mockResolvedValue({
      type: "invoice.paid",
      data: { object: { object: "invoice", id: "in_1" } },
    });

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(200);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(STRIPE_EVENT_RESULT.NO_SUBSCRIPTION);
    expect(commerceMock).toHaveBeenCalledWith({ event: expect.objectContaining({ type: "invoice.paid" }) });
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
  });

  test("delivers duplicate verified events to native intake without changing their identity", async () => {
    const event = { id: "evt_original", type: "invoice.paid", data: { object: { object: "invoice", id: "in_1" } } };
    constructEventMock.mockResolvedValue(event);

    const first = await POST({ request: signedRequest(), dispatch, createAuth });
    const second = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(constructEventMock).toHaveBeenCalledTimes(2);
    expect(dispatch).toHaveBeenCalledTimes(2);
    expect(dispatch.mock.calls[0]?.[0].event).toBe(event);
    expect(dispatch.mock.calls[1]?.[0].event).toBe(event);
    expect(commerceMock).toHaveBeenCalledTimes(2);
    expect(commerceMock.mock.calls[0]?.[0].event).toBe(event);
    expect(commerceMock.mock.calls[1]?.[0].event).toBe(event);
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    expect(reconcileMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe(STRIPE_EVENT_RESULT.NO_SUBSCRIPTION);
  });

  test("a monetary intake failure retries even when the event has no subscription", async () => {
    const failure = new Error("payment_receipt_unavailable");
    constructEventMock.mockResolvedValue({ type: "invoice.paid", data: { object: { object: "invoice", id: "in_1" } } });
    commerceMock.mockRejectedValue(failure);

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(500);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("handler_error");
    expect(recordSpanExceptionMock).toHaveBeenCalledWith(expect.objectContaining({ error: failure }));
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    expect(reconcileMock).not.toHaveBeenCalled();
  });

  test.each(["invoice.payment_failed", "invoice.payment_action_required"])("%s dispatches Commerce before the legacy subscription mirror", async (type) => {
    constructEventMock.mockResolvedValue({ type, data: { object: { object: "invoice", id: "in_1",
      parent: { subscription_details: { subscription: "sub_1" } } } } });
    retrieveSubscriptionMock.mockResolvedValue({ id: "sub_1" });
    expect((await POST({ request: signedRequest(), dispatch, createAuth })).status).toBe(200);
    expect(commerceMock).toHaveBeenCalledWith({ event: expect.objectContaining({ type }) });
    expect(retrieveSubscriptionMock).toHaveBeenCalledWith("sub_1");
    const effects = reconcileMock.mock.calls[0]?.[0].effects;
    expect(reconcileMock).toHaveBeenCalledWith({ subscription: { id: "sub_1" }, effects });
    expect(createSchedulerMock).not.toHaveBeenCalled();
    await effects.enqueueTeamSessionsRefresh("team_1");
    expect(enqueueTeamSessionsRefreshMock).toHaveBeenCalledWith("team_1");
    expect(commerceMock.mock.invocationCallOrder[0]).toBeLessThan(reconcileMock.mock.invocationCallOrder[0]);
  });

  test.each(["invoice.payment_failed", "invoice.payment_action_required"])("%s intake errors remain retryable before legacy projection", async (type) => {
    constructEventMock.mockResolvedValue({ type, data: { object: { object: "invoice", id: "in_1",
      parent: { subscription_details: { subscription: "sub_1" } } } } });
    commerceMock.mockRejectedValue(new Error("invoice_provider_unavailable"));
    expect((await POST({ request: signedRequest(), dispatch, createAuth })).status).toBe(500);
    expect(retrieveSubscriptionMock).not.toHaveBeenCalled();
    expect(reconcileMock).not.toHaveBeenCalled();
  });

  test("tags a refused signature without an exception", async () => {
    const failure = new Error("signature mismatch");
    constructEventMock.mockRejectedValue(failure);

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(400);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("bad_signature");
    expect(spanAttributes.has(EVENT_TYPE_ATTRIBUTE)).toBe(false);
    expect(recordSpanExceptionMock).not.toHaveBeenCalled();
    expect(createSchedulerMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("tags a missing signature header as a bad request", async () => {
    const response = await POST({ request: new Request("https://example.com/api/stripe/webhook", {
      method: "POST",
      body: "{}",
    }), dispatch, createAuth });

    expect(response.status).toBe(400);
    expect(constructEventMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("bad_request");
  });

  test("refuses partial Stripe configuration without verifying or dispatching", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(400);
    expect(await response.text()).toBe("Bad request");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("bad_request");
    expect(spanAttributes.has(EVENT_TYPE_ATTRIBUTE)).toBe(false);
    expect(constructEventMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
    expect(recordSpanExceptionMock).not.toHaveBeenCalled();
    expect(createSchedulerMock).not.toHaveBeenCalled();
  });

  test("tags a template with no Stripe config as not configured", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    vi.stubEnv("NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY", "");

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(200);
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("not_configured");
    expect(constructEventMock).not.toHaveBeenCalled();
    expect(dispatch).not.toHaveBeenCalled();
  });

  test("tags a handler failure, records it, and still returns 500 so Stripe retries", async () => {
    const failure = new Error("stripe unavailable");
    constructEventMock.mockResolvedValue(buildEvent(HANDLED_EVENT_TYPE));
    retrieveSubscriptionMock.mockRejectedValue(failure);

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(500);
    expect(reconcileMock).not.toHaveBeenCalled();
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("handler_error");
    expect(recordSpanExceptionMock).toHaveBeenCalledWith(expect.objectContaining({ error: failure }));
  });

  test("a rejected post-write session refresh remains retryable", async () => {
    const failure = new Error("refresh_queue_unavailable");
    constructEventMock.mockResolvedValue(buildEvent(HANDLED_EVENT_TYPE));
    retrieveSubscriptionMock.mockResolvedValue({ id: "sub_1" });
    reconcileMock.mockImplementationOnce(async ({ effects }) => {
      await effects.enqueueTeamSessionsRefresh("team_1");
    });
    enqueueTeamSessionsRefreshMock.mockRejectedValueOnce(failure);

    const response = await POST({ request: signedRequest(), dispatch, createAuth });

    expect(response.status).toBe(500);
    expect(enqueueTeamSessionsRefreshMock).toHaveBeenCalledWith("team_1");
    expect(spanAttributes.get(OUTCOME_ATTRIBUTE)).toBe("handler_error");
    expect(recordSpanExceptionMock).toHaveBeenCalledWith(expect.objectContaining({ error: failure }));
  });
});

function buildEvent(type: string) {
  return { type, data: { object: { object: "subscription", id: "sub_1" } } };
}

// Signature checks are mocked, so any header value reaches `constructEventAsync`.
function signedRequest(): Request {
  return new Request("https://example.com/api/stripe/webhook", {
    method: "POST",
    body: "{}",
    headers: { "stripe-signature": "t=1,v1=unit" },
  });
}
