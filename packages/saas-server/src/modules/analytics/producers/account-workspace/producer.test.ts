/** @aiPurpose Verify one producer boundary isolates delivery failures and never invents attribution. */
import { beforeEach, describe, expect, it, vi } from "vitest";

import { createAccountWorkspaceAnalytics } from "./producer";
import type { AccountWorkspaceAttribution, AccountWorkspaceFact } from "./facts";

vi.mock("server-only", () => ({}));
const record = vi.fn();
const bindContext = vi.fn();
let clock = 1_790_000_000_000;
let attempt = 0;
const producer = createAccountWorkspaceAnalytics({
  events: { record }, contexts: { bindUser: bindContext },
  now: () => clock, randomId: () => `attempt-${++attempt}`,
});
const { recordFact: recordAccountWorkspaceFact, recordLogin: recordAccountWorkspaceLogin, bindAuthentication: bindAccountWorkspaceAuthentication } = producer;

const analytics: AccountWorkspaceAttribution = { contextId: "internal-context", sourceSurface: "web" };
const fact: AccountWorkspaceFact = { kind: "account_created", userId: "internal-user", method: "password", occurredAt: 1_790_000_000_000 };

beforeEach(() => {
  vi.clearAllMocks();
  clock = 1_790_000_000_000;
  attempt = 0;
  record.mockResolvedValue({ status: "pending" });
  bindContext.mockResolvedValue(true);
});

describe("account/workspace producer boundary", () => {
  it("passes the native event, original occurrence time and internal identity separately", async () => {
    await recordAccountWorkspaceFact({ fact, analytics });
    expect(record).toHaveBeenCalledWith({
      sourceKey: "account:internal-user", occurredAt: fact.occurredAt,
      event: { name: "sign_up", params: { method: "password" } },
      policy: { locales: [], items: [], pages: [], currencyMinorUnits: {} },
      sourceSurface: "web", contextId: "internal-context",
    });
  });

  it("reprojects the same committed fact with the same outbox deduplication identity", async () => {
    await recordAccountWorkspaceFact({ fact, analytics });
    await recordAccountWorkspaceFact({ fact, analytics });
    expect(record.mock.calls[1]?.[0]).toEqual(record.mock.calls[0]?.[0]);
  });

  it("preserves native session identity and occurrence time on replay without inventing a login attempt", async () => {
    const nativeFact: AccountWorkspaceFact = {
      kind: "authenticated", attemptId: "native-session", method: "github", intent: "explicit_login", occurredAt: fact.occurredAt,
    };
    clock = fact.occurredAt + 60_000;
    await recordAccountWorkspaceFact({ fact: nativeFact, analytics });
    await recordAccountWorkspaceFact({ fact: nativeFact, analytics });
    expect(record.mock.calls[0]?.[0]).toMatchObject({
      sourceKey: "authentication:native-session", occurredAt: nativeFact.occurredAt,
      event: { name: "login", params: { method: nativeFact.method } }, sourceSurface: "web", contextId: analytics.contextId,
    });
    expect(record.mock.calls[1]?.[0]).toEqual(record.mock.calls[0]?.[0]);
    expect(attempt).toBe(0);
    expect(bindContext).not.toHaveBeenCalled();
  });

  it.each([undefined, { sourceSurface: "web", contextId: null }, { sourceSurface: "rest", contextId: "internal-context" }, { sourceSurface: "mcp", contextId: "internal-context" }] as const)("skips absent or machine attribution: %o", async (attribution) => {
    await recordAccountWorkspaceFact({ fact, analytics: attribution });
    expect(record).not.toHaveBeenCalled();
  });

  it("does not persist excluded hydration or already-verified facts", async () => {
    await recordAccountWorkspaceFact({ analytics, fact: { kind: "authenticated", method: "password", attemptId: "internal-attempt", intent: "session_refresh", occurredAt: fact.occurredAt } });
    await recordAccountWorkspaceFact({ analytics, fact: { kind: "email_verification", userId: "internal-user", previouslyVerified: true, nowVerified: true, occurredAt: fact.occurredAt } });
    expect(record).not.toHaveBeenCalled();
  });

  it("delivery failure cannot reject the committed business operation or leak identifiers into logs", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      record.mockRejectedValue(new Error("sensitive backend detail"));
      await expect(recordAccountWorkspaceFact({ fact, analytics })).resolves.toBeUndefined();
      expect(log).toHaveBeenCalledWith("Account/workspace analytics recording failed");
    } finally {
      log.mockRestore();
    }
  });

  it("assigns independent nonsecret identities only to explicitly requested login recording", async () => {
    await recordAccountWorkspaceLogin({ analytics, method: "passkey", userId: "resolved-user" });
    await recordAccountWorkspaceLogin({ analytics, method: "passkey", userId: "resolved-user" });
    expect(record.mock.calls[0]?.[0].event).toEqual({ name: "login", params: { method: "passkey" } });
    expect(record.mock.calls[0]?.[0].sourceKey).not.toBe(record.mock.calls[1]?.[0].sourceKey);
  });
});

describe("trusted anonymous-to-account handoff", () => {
  it("keeps the signup context and original fact while binding after successful session creation", async () => {
    await recordAccountWorkspaceFact({ analytics, fact });
    await expect(bindAccountWorkspaceAuthentication({ analytics, userId: fact.userId })).resolves.toBe(analytics);
    expect(bindContext).toHaveBeenCalledWith({ contextId: "internal-context", userId: "internal-user" });
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0]?.[0]).toMatchObject({ contextId: analytics.contextId, occurredAt: fact.occurredAt, event: { name: "sign_up" } });
  });

  it("binds the proven account before recording login without changing the successful authentication time", async () => {
    clock = fact.occurredAt;
    bindContext.mockImplementationOnce(async () => {
      clock += 500;
      return true;
    });
    await recordAccountWorkspaceLogin({ analytics, method: "password", userId: "resolved-user" });
    expect(bindContext).toHaveBeenCalledWith({ contextId: analytics.contextId, userId: "resolved-user" });
    expect(bindContext.mock.invocationCallOrder[0]).toBeLessThan(record.mock.invocationCallOrder[0]);
    expect(record.mock.calls[0]?.[0]).toMatchObject({ contextId: analytics.contextId, occurredAt: fact.occurredAt, event: { name: "login" } });
  });

  it.each(["refused", "failed"])("preserves auth success and skips login when context binding is %s", async (outcome) => {
    if (outcome === "refused") {
      bindContext.mockResolvedValueOnce(false);
    } else {
      bindContext.mockRejectedValueOnce(new Error("D1 unavailable"));
    }
    await expect(recordAccountWorkspaceLogin({ analytics, method: "google", userId: "resolved-user" })).resolves.toBeUndefined();
    expect(record).not.toHaveBeenCalled();
  });

  it.each([undefined, { sourceSurface: "web", contextId: null }, { sourceSurface: "rest", contextId: "internal-context" }] as const)("does not bind absent or machine attribution: %o", async (attribution) => {
    await expect(bindAccountWorkspaceAuthentication({ analytics: attribution, userId: "resolved-user" })).resolves.toBeUndefined();
    expect(bindContext).not.toHaveBeenCalled();
  });
});

