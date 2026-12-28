/** @aiPurpose Pins analytics retry uncertainty, account binding and GA session attribution bounds. */
import { expect, test } from "vitest";
import { ANALYTICS_LIMITS, type AnalyticsBrowserContext } from "../contracts";
import { ANALYTICS_DELIVERY, classifyAnalyticsResponse, createMeasurementPayload, selectAnalyticsAccountBinding, selectAnalyticsContextReplacement, selectAnalyticsRetry } from "../policy/index";

const NOW = 1_800_000_000_000;
const context: AnalyticsBrowserContext = {
  clientId: "123.456",
  sessionId: "1800000000",
  capturedAt: NOW - 60_000,
  expiresAt: NOW + 60_000,
  consentRevision: "grant-1",
};

test("unknown Measurement Protocol outcomes remain unknown through expiry and exhausted retries", () => {
  expect(selectAnalyticsRetry({ attempts: 1, occurredAt: NOW - 1, now: NOW, unknown: true }).state).toBe("unknown");
  expect(selectAnalyticsRetry({ attempts: ANALYTICS_DELIVERY.maxAttempts, occurredAt: NOW - 1, now: NOW, unknown: true }))
    .toMatchObject({ state: "unknown", nextAttemptAt: null });
  expect(selectAnalyticsRetry({ attempts: 1, occurredAt: NOW - 73 * 60 * 60_000, now: NOW, unknown: true }))
    .toMatchObject({ state: "unknown", nextAttemptAt: null });
});

test("classifies rate limiting, uncertain transport and permanent schema responses", () => {
  expect(classifyAnalyticsResponse(429)).toBe("retry");
  expect(classifyAnalyticsResponse(503)).toBe("unknown");
  expect(classifyAnalyticsResponse(400)).toBe("permanent-schema-error");
  expect(classifyAnalyticsResponse(204)).toBe("accepted");
});

test("uses bounded exponential retries and refuses a retry outside the original event window", () => {
  expect(selectAnalyticsRetry({ attempts: 1, occurredAt: NOW - 1, now: NOW, unknown: false }))
    .toEqual({ state: "retry", reason: "transport_retry", nextAttemptAt: NOW + ANALYTICS_DELIVERY.retryBaseMs });
  expect(selectAnalyticsRetry({ attempts: 2, occurredAt: NOW - 1, now: NOW, unknown: false }).nextAttemptAt)
    .toBe(NOW + 2 * ANALYTICS_DELIVERY.retryBaseMs);
  expect(selectAnalyticsRetry({ attempts: ANALYTICS_DELIVERY.maxAttempts, occurredAt: NOW - 1, now: NOW, unknown: false }))
    .toMatchObject({ state: "skipped", nextAttemptAt: null });
  expect(selectAnalyticsRetry({ attempts: 1, occurredAt: NOW - ANALYTICS_LIMITS.eventAgeMs + 1, now: NOW, unknown: false }))
    .toEqual({ state: "expired", reason: "retry_window_elapsed", nextAttemptAt: null });
  expect(selectAnalyticsRetry({ attempts: 1, occurredAt: NOW - ANALYTICS_LIMITS.eventAgeMs, now: NOW, unknown: false }))
    .toEqual({ state: "expired", reason: "expired_event", nextAttemptAt: null });
});

test.each([401, 403, 404, 413])("does not retry permanent HTTP %i", (status) => {
  expect(classifyAnalyticsResponse(status)).toBe("permanent");
});

test("binds anonymous facts once and refuses account switches or revoked context", () => {
  const input = { targetUserId: "user-1", revokedAt: null, expiresAt: NOW + 1, now: NOW };
  expect(selectAnalyticsAccountBinding({ ...input, currentUserId: null })).toBe("bind");
  expect(selectAnalyticsAccountBinding({ ...input, currentUserId: "user-1" })).toBe("already-bound");
  expect(selectAnalyticsAccountBinding({ ...input, currentUserId: "user-2" })).toBe("refuse");
  expect(selectAnalyticsAccountBinding({ ...input, currentUserId: null, revokedAt: NOW })).toBe("refuse");
  expect(selectAnalyticsAccountBinding({ ...input, currentUserId: null, expiresAt: NOW })).toBe("refuse");
});

test("only a changed full-reload capability requires old-cookie revocation", () => {
  expect(selectAnalyticsContextReplacement({ previousToken: null, nextToken: "new" })).toBe("retain");
  expect(selectAnalyticsContextReplacement({ previousToken: "same", nextToken: "same" })).toBe("retain");
  expect(selectAnalyticsContextReplacement({ previousToken: "old", nextToken: "new" })).toBe("revoke-previous");
});

test("omits stale and provider session identifiers while retaining client association", () => {
  const event = { name: "sign_up", params: { method: "password" } } as const;
  const recent = createMeasurementPayload({ event, context: { ...context, capturedAt: NOW - 60_000 }, occurredAt: NOW - 1, sourceSurface: "web", now: NOW });
  const stale = createMeasurementPayload({ event, context: { ...context, capturedAt: NOW - 6 * 60_000 }, occurredAt: NOW - 1, sourceSurface: "web", now: NOW });
  const provider = createMeasurementPayload({ event, context, occurredAt: NOW - 1, sourceSurface: "provider", now: NOW });
  expect(recent.events[0]?.params.session_id).toBe(1_800_000_000);
  expect(stale).toMatchObject({ client_id: context.clientId });
  expect(stale.events[0]?.params).not.toHaveProperty("session_id");
  expect(provider.events[0]?.params).not.toHaveProperty("session_id");
});

test("MP mapping pins original transaction/time and contains no local delivery metadata", () => {
  const event = { name: "refund", params: { transaction_id: "native:invoice:inv-1", currency: "USD", value: 5 } } as const;
  const input = { event, context, occurredAt: NOW - 1, sourceSurface: "provider", now: NOW } as const;
  const payload = createMeasurementPayload(input);
  expect(createMeasurementPayload({ ...input, now: NOW + 60_000 })).toEqual(payload);
  expect(payload).toEqual({ client_id: context.clientId, timestamp_micros: (NOW - 1) * 1000, events: [{ name: event.name, params: event.params }] });
  expect(JSON.stringify(payload)).not.toContain("consentRevision");
});

test("MP mapping respects exact canonical session deadline and integer transport shape", () => {
  const input = { event: { name: "email_verified", params: {} }, context: { ...context, capturedAt: NOW }, occurredAt: NOW, sourceSurface: "web", now: NOW } as const;
  const deadline = NOW + ANALYTICS_LIMITS.sessionAssociationAgeMs;
  expect(createMeasurementPayload({ ...input, now: deadline }).events[0]?.params).toHaveProperty("session_id", 1_800_000_000);
  expect(createMeasurementPayload({ ...input, now: deadline + 1 }).events[0]?.params).not.toHaveProperty("session_id");
  expect(createMeasurementPayload({ ...input, context: { ...input.context, sessionId: "99999999999999999999" } }).events[0]?.params).not.toHaveProperty("session_id");
});
