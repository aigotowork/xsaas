/** @aiPurpose Verify injected Analytics Repo, outbox claims and post-commit delivery boundaries. */
import { describe, expect, it, vi } from "vitest";
import type { AnalyticsContextRepo, AnalyticsOutboxRepo } from "@xsaas/saas-server/modules/analytics/repository/index.ts";
import { createAnalyticsService } from "../service";
import type { AnalyticsDependencies } from "../ports";
import type { AnalyticsOutboxRecord } from "../../model/index";
import { ANALYTICS_DELIVERY } from "../../policy/index";
import { ANALYTICS_LIMITS } from "../../contracts";
import { policyFixture } from "../../catalog/fixtures";

vi.mock("server-only", () => ({}));

const NOW = 1_790_000_000_000;
const CONTEXT = { id: "context", userId: null, revokedAt: null, clientId: "123456.987654", sessionId: "1730000000",
  consentRevision: "consent_1", capturedAt: NOW - 1000, expiresAt: NOW - 1000 + ANALYTICS_LIMITS.contextAgeMs };

function harness() {
  let clock = NOW;
  let sequence = 0;
  const contexts = {
    syncAtomically: vi.fn<AnalyticsContextRepo["syncAtomically"]>().mockResolvedValue("context"),
    getId: vi.fn<AnalyticsContextRepo["getId"]>().mockResolvedValue("context"),
    find: vi.fn<AnalyticsContextRepo["find"]>().mockResolvedValue(CONTEXT),
    bindUserIfAnonymous: vi.fn<AnalyticsContextRepo["bindUserIfAnonymous"]>().mockResolvedValue(true),
    read: vi.fn<AnalyticsContextRepo["read"]>().mockResolvedValue({ ...CONTEXT, sessionId: CONTEXT.sessionId }),
    revoke: vi.fn<AnalyticsContextRepo["revoke"]>().mockResolvedValue(undefined),
    bindSource: vi.fn<AnalyticsContextRepo["bindSource"]>().mockResolvedValue(undefined),
    readSource: vi.fn<AnalyticsContextRepo["readSource"]>().mockResolvedValue("context"),
  };
  const outbox = {
    persist: vi.fn<AnalyticsOutboxRepo["persist"]>().mockResolvedValue({ status: "pending", recordId: "record" }),
    claim: vi.fn<AnalyticsOutboxRepo["claim"]>().mockResolvedValue(recordFixture()),
    finish: vi.fn<AnalyticsOutboxRepo["finish"]>().mockResolvedValue(undefined),
    sweep: vi.fn<AnalyticsOutboxRepo["sweep"]>().mockResolvedValue(["record"]),
    markDispatched: vi.fn<AnalyticsOutboxRepo["markDispatched"]>().mockResolvedValue(undefined),
    countStates: vi.fn<AnalyticsOutboxRepo["countStates"]>().mockResolvedValue([{ state: "accepted", total: 3 }]),
  };
  const queue = { enqueue: vi.fn<AnalyticsDependencies["queue"]["enqueue"]>().mockResolvedValue(undefined),
    enqueueBatch: vi.fn<AnalyticsDependencies["queue"]["enqueueBatch"]>().mockResolvedValue(undefined) };
  const transport = { send: vi.fn<AnalyticsDependencies["transport"]["send"]>().mockResolvedValue(204) };
  const config = vi.fn<AnalyticsDependencies["config"]>().mockReturnValue({ enabled: true, browserEnabled: true,
    serverEnabled: true, state: "configured-to-attempt", missingKeys: [], measurementId: "G-TEST123456", apiSecret: "secret" });
  const hashToken = vi.fn<AnalyticsDependencies["hashToken"]>().mockImplementation(async (token) => `hashed:${token}`);
  const dependencies = { repo: { contexts, outbox }, queue, transport, config, now: () => clock,
    randomId: () => `claim-${++sequence}`, hashToken } satisfies AnalyticsDependencies;
  const service = createAnalyticsService(dependencies);
  return { service, dependencies, contexts, outbox, queue, transport, config, hashToken, advance: (amount: number) => { clock += amount; } };
}

function recordFixture(): AnalyticsOutboxRecord {
  return { id: "record", sourceKey: "account:original", eventName: "sign_up", event: { name: "sign_up", params: { method: "password" } },
    sourceSurface: "web", contextId: "context", consentRevision: "consent_1", occurredAt: NOW - 500,
    createdAt: NOW, updatedAt: NOW, mappingVersion: ANALYTICS_DELIVERY.mappingVersion, state: "unknown", reason: null,
    attempts: 1, nextAttemptAt: NOW, dispatchAfter: null, claimToken: "claim-1", claimUntil: NOW + ANALYTICS_DELIVERY.claimMs,
    diagnosticUntil: NOW + ANALYTICS_DELIVERY.diagnosticsMs, purgeAt: NOW + ANALYTICS_DELIVERY.receiptMs };
}

function producerInput() {
  return { sourceKey: "account:original", occurredAt: NOW - 500,
    event: { name: "sign_up", params: { method: "password" } } as const,
    policy: policyFixture(), sourceSurface: "web" as const, contextId: "context" };
}

describe("explicit analytics dependencies", () => {
  it("constructs without I/O and keeps independent graphs isolated", async () => {
    const first = harness();
    const second = harness();
    expect(first.contexts.find).not.toHaveBeenCalled();
    expect(first.config).not.toHaveBeenCalled();
    expect(first.transport.send).not.toHaveBeenCalled();
    await first.service.events.record(producerInput());
    expect(first.outbox.persist).toHaveBeenCalledOnce();
    expect(second.outbox.persist).not.toHaveBeenCalled();
    expect(second.queue.enqueue).not.toHaveBeenCalled();
  });

  it("keeps lazy store acquisition failures inside the post-commit boundary", async () => {
    const h = harness();
    const service = createAnalyticsService({
      ...h.dependencies,
      get repo(): AnalyticsDependencies["repo"] {
        throw new Error("D1 acquisition failed");
      },
    });
    await expect(service.events.record(producerInput())).resolves.toEqual({ status: "failed" });
    await expect(service.status.get()).resolves.toMatchObject({ delivery: { available: false } });
    expect(h.queue.enqueue).not.toHaveBeenCalled();
  });

  it("pins original occurrence, context revision and source identity before the wakeup", async () => {
    const h = harness();
    h.queue.enqueue.mockRejectedValue(new Error("lost wakeup"));
    await expect(h.service.events.record(producerInput())).resolves.toEqual({ status: "pending" });
    expect(h.outbox.persist).toHaveBeenCalledWith(expect.objectContaining({ sourceKey: "account:original", occurredAt: NOW - 500,
      contextId: "context", consentRevision: "consent_1", mappingVersion: ANALYTICS_DELIVERY.mappingVersion }));
    expect(h.outbox.persist.mock.invocationCallOrder[0]).toBeLessThan(h.queue.enqueue.mock.invocationCallOrder[0]);
    expect(h.queue.enqueue).toHaveBeenCalledWith({ recordId: "record", runAt: NOW });
  });

  it("does not fail committed business writes on store failure, or infer missing consent", async () => {
    const h = harness();
    h.outbox.persist.mockRejectedValueOnce(new Error("store unavailable"));
    await expect(h.service.events.record(producerInput())).resolves.toEqual({ status: "failed" });
    expect(h.queue.enqueue).not.toHaveBeenCalled();
    await h.service.events.record({ ...producerInput(), contextId: null });
    expect(h.outbox.persist).toHaveBeenLastCalledWith(expect.objectContaining({ event: null, state: "skipped", nextAttemptAt: null, contextId: null }));
  });

  it("rechecks revocation after claim and never calls the transport after withdrawal", async () => {
    const h = harness();
    h.contexts.read.mockResolvedValue(null);
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.transport.send).not.toHaveBeenCalled();
    expect(h.outbox.finish).toHaveBeenCalledWith(expect.objectContaining({ state: "skipped", reason: "consent_revoked_or_expired", claimToken: "claim-1" }));
  });

  it("preserves original MP time and identity while later reads advance the clock", async () => {
    const h = harness();
    h.contexts.read.mockImplementationOnce(async () => { h.advance(500); return CONTEXT; });
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.transport.send).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ client_id: CONTEXT.clientId, timestamp_micros: (NOW - 500) * 1000 }) }));
    expect(h.outbox.finish).toHaveBeenCalledWith(expect.objectContaining({ state: "accepted", now: NOW + 500 }));
  });

  it("keeps prior transport uncertainty on a permanent response and retries exceptions with the same record ID", async () => {
    const h = harness();
    h.outbox.claim.mockResolvedValueOnce({ ...recordFixture(), reason: "transport_unknown" });
    h.transport.send.mockResolvedValueOnce(400);
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.outbox.finish).toHaveBeenLastCalledWith(expect.objectContaining({ state: "unknown", reason: "permanent_schema_error" }));
    h.transport.send.mockRejectedValueOnce(new Error("private provider detail"));
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.outbox.finish).toHaveBeenLastCalledWith(expect.objectContaining({ state: "unknown", reason: "transport_unknown", nextAttemptAt: NOW + ANALYTICS_DELIVERY.retryBaseMs }));
    expect(h.queue.enqueue).toHaveBeenCalledWith({ recordId: "record", runAt: NOW + ANALYTICS_DELIVERY.retryBaseMs });
  });

  it("does not dispatch a record without an atomic claim", async () => {
    const h = harness();
    h.outbox.claim.mockResolvedValue(null);
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.contexts.read).not.toHaveBeenCalled();
    expect(h.transport.send).not.toHaveBeenCalled();
  });

  it.each([false, true])("retains prior uncertainty %s through a missing persisted event before config or context reads", async (priorUnknown) => {
    const h = harness();
    h.outbox.claim.mockResolvedValueOnce({ ...recordFixture(), event: null, reason: priorUnknown ? "transport_unknown" : null });
    await h.service.delivery.deliver({ recordId: "record" });
    expect(h.config).not.toHaveBeenCalled();
    expect(h.contexts.read).not.toHaveBeenCalled();
    expect(h.transport.send).not.toHaveBeenCalled();
    expect(h.outbox.finish).toHaveBeenCalledWith(expect.objectContaining({ state: priorUnknown ? "unknown" : "skipped", reason: "invalid_persisted_event" }));
  });

  it("persists retry before a failed queue wakeup without losing the original occurrence", async () => {
    const h = harness();
    h.transport.send.mockResolvedValueOnce(429);
    h.queue.enqueue.mockRejectedValueOnce(new Error("queue unavailable"));
    await expect(h.service.delivery.deliver({ recordId: "record" })).resolves.toBeUndefined();
    expect(h.outbox.finish).toHaveBeenCalledWith(expect.objectContaining({ state: "retry", reason: "transport_retry", nextAttemptAt: NOW + ANALYTICS_DELIVERY.retryBaseMs }));
    expect(h.outbox.finish.mock.invocationCallOrder[0]).toBeLessThan(h.queue.enqueue.mock.invocationCallOrder[0]);
    expect(h.transport.send).toHaveBeenCalledWith(expect.objectContaining({ payload: expect.objectContaining({ timestamp_micros: (NOW - 500) * 1000 }) }));
  });

  it("passes the original cron time and bounded page, marking dispatch only after a batch send", async () => {
    const h = harness();
    const originalTime = NOW - 1000;
    expect(await h.service.delivery.recover({ now: new Date(originalTime), limit: 5000 })).toBe(1);
    expect(h.outbox.sweep).toHaveBeenCalledWith({ now: originalTime, limit: ANALYTICS_DELIVERY.pageSize, enabled: true });
    expect(h.queue.enqueueBatch).toHaveBeenCalledWith({ recordIds: ["record"], runAt: originalTime });
    expect(h.queue.enqueueBatch.mock.invocationCallOrder[0]).toBeLessThan(h.outbox.markDispatched.mock.invocationCallOrder[0]);
    h.outbox.markDispatched.mockClear();
    h.queue.enqueueBatch.mockRejectedValueOnce(new Error("queue failed"));
    await expect(h.service.delivery.recover()).rejects.toThrow("queue failed");
    expect(h.outbox.markDispatched).not.toHaveBeenCalled();
  });

  it("returns safe unavailable status without credentials or persisted payloads", async () => {
    const h = harness();
    h.outbox.countStates.mockRejectedValueOnce(new Error("sensitive database detail"));
    const status = await h.service.status.get();
    expect(status.delivery).toEqual({ available: false });
    expect(JSON.stringify(status)).not.toContain("secret");
    expect(status.configuration).not.toHaveProperty("measurementId");
  });

  it("hashes both capabilities before one atomic replacement and refuses account transfer", async () => {
    const h = harness();
    const token = "a".repeat(64);
    const previousToken = "b".repeat(64);
    await h.service.contexts.sync({ contextToken: token, previousToken, clientId: CONTEXT.clientId, consentRevision: "consent_1", userId: null });
    expect(h.contexts.syncAtomically).toHaveBeenCalledWith(expect.objectContaining({ token: `hashed:${token}`, previousHash: `hashed:${previousToken}`, now: NOW }));
    expect(h.contexts.syncAtomically.mock.calls[0]?.[0]).not.toHaveProperty("contextToken");
    h.contexts.find.mockResolvedValueOnce({ ...CONTEXT, userId: "original-user" });
    expect(await h.service.contexts.bindUser({ contextId: "context", userId: "different-user" })).toBe(false);
    expect(h.contexts.bindUserIfAnonymous).not.toHaveBeenCalled();
  });
});
