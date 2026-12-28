/** @aiPurpose Covers routing tokens, conflicting provider facts and unsafe retry/retention boundaries. */
import { describe, expect, test } from "vitest";
import { buildSupportReplyAddress, mayPurgeEmailContent, parseSupportRecipient, selectEmailRetry, selectStaleEmailAttempt } from "../rules";
import { EMAIL_UNKNOWN_AFTER_MS } from "../constants";

describe("email domain decisions", () => {
  test("unknown plus details are admitted and preserve token case", () => {
    const baseAddress = "support@example.test";
    const address = buildSupportReplyAddress({ baseAddress, token: "Unknown_aB1" });
    expect(address).toBe("support+Unknown_aB1@example.test");
    expect(parseSupportRecipient({ baseAddress, address: address ?? "" })).toEqual({ detail: "Unknown_aB1" });
    expect(parseSupportRecipient({ baseAddress, address: "support@example.test" })).toEqual({ detail: null });
    expect(parseSupportRecipient({ baseAddress, address: "support+bad.detail@example.test" })).toBeNull();
    expect(parseSupportRecipient({ baseAddress, address: "support+token@other.test" })).toBeNull();
  });

  test("reply addresses respect the local-part limit", () => {
    expect(buildSupportReplyAddress({ baseAddress: `${"s".repeat(50)}@example.test`, token: "t".repeat(22) })).toBeNull();
  });

  test("a lost result never becomes permission to resend or delete support evidence", () => {
    expect(selectEmailRetry({ submission: "unknown", attempts: 1 })).toBe("EMAIL_RETRY_UNSAFE");
    expect(selectEmailRetry({ submission: "sending", attempts: 1 })).toBe("EMAIL_RETRY_UNSAFE");
    expect(mayPurgeEmailContent({ purpose: "support", submission: "unknown" })).toBe(false);
    expect(mayPurgeEmailContent({ purpose: "transactional", submission: "unknown" })).toBe(true);
    expect(selectEmailRetry({ submission: "not-accepted", attempts: 5 })).toBe("EMAIL_ATTEMPTS_EXHAUSTED");
    expect(selectEmailRetry({ submission: "not-accepted", attempts: 1 })).toBeNull();
  });

  test("stale recovery keeps the original token and includes the exact timeout boundary", () => {
    const now = new Date("2026-11-02T12:00:00.000Z");
    const message = { submission: "sending" as const, activeAttemptToken: "original", updatedAt: new Date(now.getTime() - EMAIL_UNKNOWN_AFTER_MS) };
    expect(selectStaleEmailAttempt({ message, now })).toBe("original");
    expect(selectStaleEmailAttempt({ message: { ...message, updatedAt: new Date(message.updatedAt.getTime() + 1) }, now })).toBeNull();
    expect(selectStaleEmailAttempt({ message: { ...message, activeAttemptToken: null }, now })).toBeNull();
    expect(selectStaleEmailAttempt({ message: { ...message, submission: "unknown" }, now })).toBeNull();
  });
});
