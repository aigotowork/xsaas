/** @aiPurpose Verify revocation, D1 atomic replacement, local deduplication and bounded GA delivery. */
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { analyticsContextTable as contexts, analyticsOutboxTable as outbox, analyticsSourceContextTable as sources } from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/contracts.ts";
import { policyFixture } from "@xsaas/saas-server/modules/analytics/catalog/fixtures.ts";
import { createAnalyticsRepo } from "@xsaas/saas-server/modules/analytics/repository/index.ts";
import { createAnalyticsService, createAnalyticsQueue, createMeasurementProtocolTransport, ANALYTICS_DELIVERY, type AnalyticsProducerInput, type AnalyticsService } from "@xsaas/saas-server/modules/analytics/server/index.ts";
import { createRandomId, hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

let analytics: AnalyticsService;

const runtime = vi.hoisted(() => ({ enabled: true }));
const TOKEN = "a".repeat(64);
const NEXT_TOKEN = "b".repeat(64);
const requests: Request[] = [];
const CONTEXT = {
  contextToken: TOKEN, clientId: "123456.987654", sessionId: "1730000000",
  consentRevision: "integration_1", userId: null,
};

beforeEach(async () => {
  runtime.enabled = true;
  requests.length = 0;
  vi.restoreAllMocks();
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS reject_analytics_revocation").run();
  await getDB().delete(outbox);
  await getDB().delete(sources);
  await getDB().delete(contexts);
  vi.stubGlobal("fetch", vi.fn<typeof fetch>(async (input, init) => {
    requests.push(new Request(input, init));
    return new Response(null, { status: 204 });
  }));
  analytics = createAnalyticsService({
    repo: createAnalyticsRepo({ db: getDB() }),
    queue: createAnalyticsQueue({ queue: env.SCHEDULER_QUEUE, now: Date.now }),
    transport: createMeasurementProtocolTransport({ request: fetch }),
    config: () => ({ enabled: runtime.enabled, browserEnabled: runtime.enabled, serverEnabled: runtime.enabled,
      measurementId: "G-TEST123456", apiSecret: "integration-fixture-secret",
      state: runtime.enabled ? "configured-to-attempt" : "off", missingKeys: [] }),
    now: Date.now, randomId: createRandomId, hashToken,
  });
});

afterEach(async () => {
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS reject_analytics_revocation").run();
  vi.unstubAllGlobals();
});

test("revocation arriving before sync creates a tombstone that delayed sync cannot resurrect", async () => {
  await analytics.contexts.revoke(TOKEN);
  expect(await analytics.contexts.sync(CONTEXT)).toBeNull();
  expect(await analytics.contexts.getId({ contextToken: TOKEN, userId: null })).toBeNull();
  const [row] = await getDB().select().from(contexts);
  expect(row).toMatchObject({ clientId: null, sessionId: null, userId: null });
  expect(row.revokedAt).not.toBeNull();
});

test("trusted authentication binds once and cannot transfer attribution to another account", async () => {
  const contextId = await analytics.contexts.sync(CONTEXT);
  expect(await analytics.contexts.bindUser({ contextId, userId: "first-account" })).toBe(true);
  expect(await analytics.contexts.bindUser({ contextId, userId: "second-account" })).toBe(false);
  expect(await analytics.contexts.sync({ ...CONTEXT, userId: "first-account", previousToken: TOKEN })).toBe(contextId);
  expect(await analytics.contexts.getId({ contextToken: TOKEN, userId: null })).toBeNull();
  expect(await analytics.contexts.getId({ contextToken: TOKEN, userId: "first-account" })).toBe(contextId);
});

test("replacement atomically revokes the prior capability and retains only the new attribution", async () => {
  const oldId = await analytics.contexts.sync(CONTEXT);
  const nextId = await analytics.contexts.sync({ ...CONTEXT, contextToken: NEXT_TOKEN, previousToken: TOKEN });
  expect(nextId).not.toBeNull();
  expect(await analytics.contexts.read({ contextId: oldId })).toBeNull();
  expect(await analytics.contexts.read({ contextId: nextId })).toMatchObject({ clientId: CONTEXT.clientId });
});

test("a failed old-token revocation rolls back creation of the replacement in the same D1 batch", async () => {
  const oldId = await analytics.contexts.sync(CONTEXT);
  await env.D1_DB.prepare(`CREATE TRIGGER reject_analytics_revocation BEFORE UPDATE ON analytics_context
    WHEN NEW.revokedAt IS NOT NULL BEGIN SELECT RAISE(ABORT, 'fixture revocation failure'); END`).run();
  await expect(analytics.contexts.sync({ ...CONTEXT, contextToken: NEXT_TOKEN, previousToken: TOKEN })).rejects.toThrow();
  expect(await analytics.contexts.getId({ contextToken: NEXT_TOKEN, userId: null })).toBeNull();
  expect(await analytics.contexts.read({ contextId: oldId })).not.toBeNull();
  expect(await getDB().select().from(contexts)).toHaveLength(1);
});

test("a source keeps its original browser association and does not adopt later consent", async () => {
  const first = await analytics.contexts.sync(CONTEXT);
  const second = await analytics.contexts.sync({ ...CONTEXT, contextToken: NEXT_TOKEN });
  await analytics.contexts.bindSource({ sourceKey: "purchase-source", contextId: first });
  await analytics.contexts.bindSource({ sourceKey: "purchase-source", contextId: second });
  expect(await analytics.contexts.readSource("purchase-source")).toBe(first);
  await analytics.contexts.revoke(TOKEN);
  expect(await analytics.contexts.read({ contextId: await analytics.contexts.readSource("purchase-source") })).toBeNull();
});

test("racing duplicate projections persist one record and duplicate wakeups perform one fetch", async () => {
  const input = await producerInput();
  await Promise.all([analytics.events.record(input), analytics.events.record(input)]);
  const rows = await getDB().select().from(outbox);
  expect(rows).toHaveLength(1);
  await Promise.all([
    analytics.delivery.deliver({ recordId: rows[0].id }),
    analytics.delivery.deliver({ recordId: rows[0].id }),
  ]);
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(requests[0].redirect).toBe("manual");
  expect(await rowById(rows[0].id)).toMatchObject({ state: "accepted", attempts: 1, event: null, nextAttemptAt: null });
  await analytics.events.record(input);
  expect(await getDB().select().from(outbox)).toHaveLength(1);
  await analytics.delivery.deliver({ recordId: rows[0].id });
  expect(fetch).toHaveBeenCalledTimes(1);
});

test("missing context is recorded as skipped and is not retroactively replaced by a later projection", async () => {
  const input = await producerInput();
  await analytics.events.record({ ...input, contextId: null });
  await analytics.events.record(input);
  const [row] = await getDB().select().from(outbox);
  expect(row).toMatchObject({ state: "skipped", event: null, nextAttemptAt: null });
  await analytics.delivery.deliver({ recordId: row.id });
  expect(fetch).not.toHaveBeenCalled();
});

test("withdrawal after projection is rechecked before network delivery", async () => {
  const record = await pendingRecord();
  await analytics.contexts.revoke(TOKEN);
  await analytics.delivery.deliver({ recordId: record.id });
  expect(fetch).not.toHaveBeenCalled();
  expect(await rowById(record.id)).toMatchObject({
    state: "skipped", reason: "consent_revoked_or_expired", event: null, contextId: null,
  });
});

test("disabling collection after projection prevents delivery without failing the committed fact", async () => {
  const record = await pendingRecord();
  runtime.enabled = false;
  await analytics.delivery.deliver({ recordId: record.id });
  expect(fetch).not.toHaveBeenCalled();
  expect(await rowById(record.id)).toMatchObject({ state: "skipped", reason: "configuration_unavailable" });
});

test("rate limiting schedules a bounded retry and a permanent schema response ends it", async () => {
  const record = await pendingRecord();
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 429 }));
  await analytics.delivery.deliver({ recordId: record.id });
  expect(await rowById(record.id)).toMatchObject({ state: "retry", attempts: 1, reason: "transport_retry" });
  await getDB().update(outbox).set({ nextAttemptAt: Date.now() }).where(eq(outbox.id, record.id));
  vi.mocked(fetch).mockResolvedValueOnce(new Response(null, { status: 400 }));
  await analytics.delivery.deliver({ recordId: record.id });
  expect(await rowById(record.id)).toMatchObject({
    state: "skipped", attempts: 2, reason: "permanent_schema_error", event: null, nextAttemptAt: null,
  });
});

test("uncertain transport remains unknown after consent is withdrawn", async () => {
  const record = await pendingRecord();
  vi.mocked(fetch).mockRejectedValueOnce(new Error("fixture disconnected"));
  await analytics.delivery.deliver({ recordId: record.id });
  expect(await rowById(record.id)).toMatchObject({ state: "unknown", reason: "transport_unknown" });
  await analytics.contexts.revoke(TOKEN);
  await getDB().update(outbox).set({ nextAttemptAt: Date.now() }).where(eq(outbox.id, record.id));
  await analytics.delivery.deliver({ recordId: record.id });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(await rowById(record.id)).toMatchObject({ state: "unknown", nextAttemptAt: null, event: null });
});

test("a redirected measurement endpoint ends delivery without following the credential-bearing URL", async () => {
  const record = await pendingRecord();
  vi.mocked(fetch).mockImplementationOnce(async (input, init) => {
    const request = new Request(input, init);
    expect(request.redirect).toBe("manual");
    return new Response(null, { status: 302, headers: { location: "https://unexpected.invalid/collect" } });
  });
  await analytics.delivery.deliver({ recordId: record.id });
  expect(fetch).toHaveBeenCalledTimes(1);
  expect(await rowById(record.id)).toMatchObject({
    state: "skipped", reason: "permanent_provider_error", nextAttemptAt: null, event: null,
  });
});

test("an exhausted abandoned claim stays unknown and maintenance removes its payload", async () => {
  const record = await pendingRecord();
  await getDB().update(outbox).set({
    state: "unknown", attempts: ANALYTICS_DELIVERY.maxAttempts,
    claimToken: "abandoned-lease", claimUntil: Date.now() - 1,
  }).where(eq(outbox.id, record.id));
  await analytics.delivery.recover();
  expect(await rowById(record.id)).toMatchObject({
    state: "unknown", reason: "attempts_exhausted", nextAttemptAt: null, claimToken: null, event: null,
  });
  expect(fetch).not.toHaveBeenCalled();
});

test("retention scrubs old diagnostics while retaining a deduplication receipt until its own deadline", async () => {
  const record = await pendingRecord();
  await getDB().update(outbox).set({
    state: "skipped", nextAttemptAt: null, diagnosticUntil: Date.now() - 1,
  }).where(eq(outbox.id, record.id));
  await analytics.delivery.recover();
  expect(await rowById(record.id)).toMatchObject({ event: null, contextId: null, consentRevision: null });
  const status = await analytics.status.get();
  expect(status.delivery).toMatchObject({ available: true, counts: { skipped: 0 } });
  await getDB().update(outbox).set({ purgeAt: Date.now() - 1 }).where(eq(outbox.id, record.id));
  await analytics.delivery.recover();
  expect(await rowById(record.id)).toBeUndefined();
});

test("expired context clears tag identifiers and does not survive as an eligible source", async () => {
  const contextId = await analytics.contexts.sync(CONTEXT);
  await analytics.contexts.bindSource({ sourceKey: "expired-source", contextId });
  await analytics.delivery.recover({ now: new Date(Date.now() + ANALYTICS_LIMITS.contextAgeMs + 1) });
  const [row] = await getDB().select().from(contexts);
  expect(row).toMatchObject({ clientId: null, sessionId: null, userId: null });
  expect(await getDB().select().from(sources)).toHaveLength(0);
});

async function producerInput(): Promise<AnalyticsProducerInput> {
  const contextId = await analytics.contexts.sync(CONTEXT);
  return {
    sourceKey: "signup-fixture", occurredAt: Date.now(),
    event: { name: "sign_up", params: { method: "password" } }, policy: policyFixture(),
    sourceSurface: "web", contextId,
  };
}

async function pendingRecord() {
  const input = await producerInput();
  await analytics.events.record({ ...input, occurredAt: Date.now() });
  const [record] = await getDB().select().from(outbox);
  expect(record.state).toBe("pending");
  return record;
}

async function rowById(id: string) {
  return getDB().select().from(outbox).where(eq(outbox.id, id)).get();
}
