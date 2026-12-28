/** @aiPurpose Verify consent, time and attribution refusal priority. */
import { describe, expect, it } from "vitest";

import { ANALYTICS_LIMITS } from "../contracts";
import { selectAnalyticsEligibility, selectAnalyticsSessionId } from "./eligibility";
import { eligibilityFixture } from "./fixtures";

describe("analytics consent, attribution and time qualification", () => {
  it("admits web and provider facts only with current consent and previously captured context", () => {
    const input = eligibilityFixture();
    expect(selectAnalyticsEligibility(input)).toEqual({ eligible: true });
    expect(selectAnalyticsEligibility({ ...input, sourceSurface: "provider" })).toEqual({ eligible: true });
  });

  it.each([
    [{ enabled: false }, "disabled"], [{ consent: "unknown" }, "consent_required"], [{ consent: "denied" }, "consent_required"],
    [{ sourceSurface: "rest" }, "unsupported_surface"], [{ sourceSurface: "mcp" }, "unsupported_surface"], [{ sourceSurface: "system" }, "unsupported_surface"],
    [{ occurredAt: -1 }, "invalid_time"], [{ occurredAt: Infinity }, "invalid_time"], [{ occurredAt: 10_000 }, "invalid_time"],
    [{ context: null }, "no_browser_context"], [{ now: ANALYTICS_LIMITS.eventAgeMs + 100_000 }, "expired_event"],
    [{ currentConsentRevision: "revision_2" }, "consent_changed"],
  ] as const)("skips invalid eligibility input %#", (patch, reason) => {
    expect(selectAnalyticsEligibility({ ...eligibilityFixture(), ...patch })).toEqual({ eligible: false, reason });
  });

  it("applies context expiry exclusively, not only the event's age", () => {
    const input = eligibilityFixture();
    const context = input.context!;
    expect(selectAnalyticsEligibility({ ...input, now: context.expiresAt - 1 })).toEqual({ eligible: true });
    expect(selectAnalyticsEligibility({ ...input, now: context.expiresAt })).toEqual({ eligible: false, reason: "expired_context" });
    expect(selectAnalyticsEligibility({ ...input, occurredAt: context.capturedAt - 1 })).toEqual({ eligible: false, reason: "invalid_browser_context" });
  });

  it.each([
    { clientId: "private@example.test" }, { clientId: "https://example.test/private" }, { clientId: "x".repeat(129) },
    { sessionId: "token_secret" }, { sessionId: "1".repeat(21) }, { capturedAt: 4000 }, { expiresAt: 1000 },
    { expiresAt: ANALYTICS_LIMITS.contextAgeMs + 1001 }, { consentRevision: "private@example.test" },
  ])("rejects malformed or unbounded attribution context %#", (patch) => {
    const input = eligibilityFixture();
    expect(selectAnalyticsEligibility({ ...input, context: { ...input.context!, ...patch } })).toEqual({ eligible: false, reason: "invalid_browser_context" });
  });

  it("does not coerce a numeric session identity into a valid context", () => {
    const input = eligibilityFixture();
    const malformed = JSON.parse(JSON.stringify({ ...input, context: { ...input.context!, sessionId: 12345 } })) as typeof input;
    expect(selectAnalyticsEligibility(malformed)).toEqual({ eligible: false, reason: "invalid_browser_context" });
  });

  it("preserves refusal priority when multiple consent and attribution guards fail", () => {
    const input = eligibilityFixture();
    expect(selectAnalyticsEligibility({ ...input, enabled: false, consent: "denied", occurredAt: -1, context: null })).toEqual({ eligible: false, reason: "disabled" });
    expect(selectAnalyticsEligibility({ ...input, consent: "denied", sourceSurface: "rest", occurredAt: -1, context: null })).toEqual({ eligible: false, reason: "consent_required" });
    expect(selectAnalyticsEligibility({ ...input, sourceSurface: "rest", occurredAt: -1, context: null })).toEqual({ eligible: false, reason: "unsupported_surface" });
    expect(selectAnalyticsEligibility({ ...input, now: input.occurredAt + ANALYTICS_LIMITS.eventAgeMs + 1, context: null })).toEqual({ eligible: false, reason: "expired_event" });
    const context = { ...input.context!, expiresAt: input.now, consentRevision: "changed" };
    expect(selectAnalyticsEligibility({ ...input, context })).toEqual({ eligible: false, reason: "expired_context" });
    expect(selectAnalyticsEligibility({ ...input, context: { ...context, clientId: "private@example.test" } })).toEqual({ eligible: false, reason: "invalid_browser_context" });
  });
});

describe("session association is shorter than consented client attribution", () => {
  it("includes the captured web session only through the conservative five-minute delivery deadline", () => {
    const context = eligibilityFixture().context!;
    const input = { context, sourceSurface: "web" as const, occurredAt: context.capturedAt, now: context.capturedAt };
    expect(selectAnalyticsSessionId(input)).toBe(context.sessionId);
    expect(selectAnalyticsSessionId({ ...input, now: context.capturedAt + ANALYTICS_LIMITS.sessionAssociationAgeMs })).toBe(context.sessionId);
    expect(selectAnalyticsSessionId({ ...input, now: context.capturedAt + ANALYTICS_LIMITS.sessionAssociationAgeMs + 1 })).toBeUndefined();
    expect(selectAnalyticsSessionId({ ...input, occurredAt: context.capturedAt - 1 })).toBeUndefined();
    expect(selectAnalyticsSessionId({ ...input, occurredAt: context.capturedAt + 1 })).toBeUndefined();
    expect(selectAnalyticsSessionId({ ...input, context: { ...context, sessionId: undefined } })).toBeUndefined();
  });

  it("keeps eligible client attribution without assigning a stale checkout session to delayed payment", () => {
    const input = eligibilityFixture();
    const capturedAt = input.context!.capturedAt;
    const context = { ...input.context!, expiresAt: capturedAt + ANALYTICS_LIMITS.contextAgeMs };
    const occurredAt = capturedAt + ANALYTICS_LIMITS.sessionAssociationAgeMs + 1;
    expect(selectAnalyticsEligibility({ ...input, sourceSurface: "provider", context, occurredAt, now: occurredAt })).toEqual({ eligible: true });
    expect(selectAnalyticsSessionId({ context, occurredAt, sourceSurface: "provider", now: occurredAt })).toBeUndefined();
    expect(selectAnalyticsSessionId({ context, occurredAt: capturedAt, sourceSurface: "provider", now: capturedAt })).toBeUndefined();
    expect(selectAnalyticsSessionId({ context, occurredAt: capturedAt + 30 * 24 * 60 * 60 * 1000, sourceSurface: "provider", now: capturedAt + 30 * 24 * 60 * 60 * 1000 })).toBeUndefined();
  });
});
