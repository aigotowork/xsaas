/** @aiPurpose Exercises email event ordering and durable deletion against real workerd D1/R2. */
import { env } from "cloudflare:workers";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { emailAttachmentTable as attachments, emailAttemptTable as attempts, emailConversationTable as conversations, emailDeliveryEventTable as events, emailMessageTable as messages, emailRequestTable as requests } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { EMAIL_CONTENT_RETENTION_MS, EMAIL_ORPHAN_MIN_AGE_MS, EMAIL_R2_PREFIX, EMAIL_UNKNOWN_AFTER_MS } from "@xsaas/saas-server/modules/email/constants.ts";
import type { EmailProviderEvent, EmailSubmission } from "@xsaas/saas-server/modules/email/index.ts";




vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: () => ({ email: { from: "sender@example.org", replyTo: "support@example.org" }, cloudflare: { accountId: "test-account" } }) }));


import { createEmailFixture } from "./helpers/email-service";
const deleteEmailContent: ReturnType<typeof createEmailFixture>["service"]["admin"]["deleteEmailContent"] = (input) => createEmailFixture().service.admin.deleteEmailContent(input);
const recoverEmailWork: ReturnType<typeof createEmailFixture>["service"]["maintenance"]["recoverEmailWork"] = (input) => createEmailFixture().service.maintenance.recoverEmailWork(input);
const runEmailRetention: ReturnType<typeof createEmailFixture>["service"]["maintenance"]["runEmailRetention"] = (input) => createEmailFixture().service.maintenance.runEmailRetention(input);
const handleEmailSendingEvent: ReturnType<typeof createEmailFixture>["service"]["events"]["handleEmailSendingEvent"] = (input) => createEmailFixture().service.events.handleEmailSendingEvent(input);
const reconcileProviderDelivery: ReturnType<typeof createEmailFixture>["repo"]["reconcileProviderDelivery"] = (input) => createEmailFixture().repo.reconcileProviderDelivery({ ...input, now: new Date() });
const recordEmailDeliveryEvent: ReturnType<typeof createEmailFixture>["service"]["events"]["recordEmailDeliveryEvent"] = (input) => createEmailFixture().service.events.recordEmailDeliveryEvent(input);
const claimOutboundAttempt: ReturnType<typeof createEmailFixture>["repo"]["claimOutboundAttempt"] = (input) => createEmailFixture().repo.claimOutboundAttempt(input);
const finishOutboundAttempt: ReturnType<typeof createEmailFixture>["repo"]["finishOutboundAttempt"] = (input) => createEmailFixture().repo.finishOutboundAttempt(input);

beforeEach(async () => {
  vi.restoreAllMocks();
  const db = getDB();
  await db.batch([db.delete(events), db.delete(attachments), db.delete(attempts), db.delete(requests), db.delete(messages), db.delete(conversations)]);
  const objects = await env.R2_BUCKET.list({ prefix: EMAIL_R2_PREFIX });
  if (objects.objects.length) {
    await env.R2_BUCKET.delete(objects.objects.map((object) => object.key));
  }
  await env.KV_STORE.delete("mail:retention:cursor");
});

test("events arriving before send persistence reconcile by exact provider and recipient", async () => {
  const message = await fixture({ submission: "sending" });
  const event = deliveryEvent("delivered");
  expect(await recordEmailDeliveryEvent({ event })).toEqual({ state: "unmatched" });
  await getDB().insert(attempts).values({ messageId: message.id, attemptNo: 1, claimToken: "original-claim", startedAt: new Date(), outcome: "accepted", providerMessageId: event.providerMessageId });
  await getDB().update(messages).set({ providerMessageId: event.providerMessageId, submission: "accepted" }).where(eq(messages.id, message.id));
  await reconcileProviderDelivery({ providerMessageId: event.providerMessageId, now: new Date() });
  expect((await readMessage(message.id))?.delivery).toBe("delivered");
  expect((await getDB().select().from(events).get())?.attemptId).toMatch(/^etry_/);
});

test("duplicates, deferred reordering and contradictory terminal observations cannot regress facts", async () => {
  const delivered = deliveryEvent("delivered");
  const message = await fixture({ providerMessageId: delivered.providerMessageId });
  await recordEmailDeliveryEvent({ event: delivered });
  expect(await recordEmailDeliveryEvent({ event: delivered })).toEqual({ state: "duplicate" });
  await recordEmailDeliveryEvent({ event: { ...deliveryEvent("deferred"), providerMessageId: delivered.providerMessageId } });
  expect((await readMessage(message.id))?.delivery).toBe("delivered");
  await Promise.all([
    recordEmailDeliveryEvent({ event: { ...deliveryEvent("bounced"), providerMessageId: delivered.providerMessageId } }),
    recordEmailDeliveryEvent({ event: { ...deliveryEvent("complained"), providerMessageId: delivered.providerMessageId } }),
  ]);
  expect(await readMessage(message.id)).toMatchObject({ delivery: "conflicting", complainedAt: expect.any(Date) });
  expect(await getDB().select().from(events)).toHaveLength(4);
});

test("wrong recipient never projects a delivery to another stored target", async () => {
  const event = deliveryEvent("delivered");
  const message = await fixture({ providerMessageId: event.providerMessageId });
  await getDB().insert(attempts).values({ messageId: message.id, attemptNo: 1, claimToken: "recipient-check", startedAt: new Date(), outcome: "accepted", providerMessageId: event.providerMessageId });
  expect(await recordEmailDeliveryEvent({ event: { ...event, recipient: "another@example.org" } })).toEqual({ state: "unmatched" });
  expect((await readMessage(message.id))?.delivery).toBe("unobserved");
  expect((await getDB().select().from(events).get())?.attemptId).toBeNull();
});

test("unsupported platform events and unconfigured sources are acknowledged without storing them", async () => {
  await handleEmailSendingEvent({ body: { type: "cf.email.sending.message.delivered", metadata: { eventSchemaVersion: 2 } } });
  const event = deliveryEvent("delivered");
  await expect(recordEmailDeliveryEvent({ event: { ...event, accountId: "other-account" } })).rejects.toMatchObject({ code: "EMAIL_FORBIDDEN" });
  expect(await getDB().select().from(events)).toHaveLength(0);
});

test("R2 deletion failure retains the manifest and retry completes original retirement", async () => {
  const message = await fixture({ submission: "pending" });
  await getDB().insert(requests).values({ sourceKind: "test", sourceId: "test", requestKey: message.id, requestedAt: new Date().toISOString(), commandKind: "contact", messageId: message.id, originalMessageId: message.id, preparedKey: message.preparedKey, acceptedAt: new Date() });
  const deletion = vi.spyOn(env.R2_BUCKET, "delete").mockRejectedValueOnce(new Error("fixture R2 outage"));
  await expect(deleteEmailContent({ messageId: message.id })).rejects.toThrow("fixture R2 outage");
  expect(await readMessage(message.id)).toMatchObject({ bodyState: "purging", submission: "not-accepted", workKind: null, purgeKeys: expect.arrayContaining([message.preparedKey]) });
  deletion.mockRestore();
  expect(await deleteEmailContent({ messageId: message.id })).toEqual({ state: "expired" });
  expect(await env.R2_BUCKET.get(message.preparedKey!)).toBeNull();
  expect(await getDB().select().from(requests).get()).toMatchObject({ originalMessageId: message.id, preparedKey: null, retiredAt: expect.any(Date) });
});

test("content freeze and a send claim cannot both win", async () => {
  const original = await fixture({ submission: "pending" });
  await getDB().update(messages).set({ nextWorkAt: new Date(), workKind: "send", activeAttemptToken: null }).where(eq(messages.id, original.id));
  const message = await readMessage(original.id);
  if (!message) {
    throw new Error("Missing concurrency fixture");
  }
  const [deletion, claim] = await Promise.allSettled([
    deleteEmailContent({ messageId: original.id }), claimOutboundAttempt({
      messageId: message.id, sendGeneration: message.sendGeneration, claimToken: "race-claim", now: new Date(),
    }),
  ]);
  expect(claim.status).toBe("fulfilled");
  if (claim.status === "fulfilled" && claim.value) {
    expect(deletion).toMatchObject({ status: "rejected", reason: { code: "EMAIL_RETRY_UNSAFE" } });
    expect(await readMessage(original.id)).toMatchObject({ submission: "sending", bodyState: "ready" });
    expect(await env.R2_BUCKET.get(original.preparedKey!)).not.toBeNull();
  } else {
    expect(deletion).toMatchObject({ status: "fulfilled", value: { state: "expired" } });
    expect(await readMessage(original.id)).toMatchObject({ submission: "not-accepted", bodyState: "expired" });
    expect(await env.R2_BUCKET.get(original.preparedKey!)).toBeNull();
  }
});

test("expired authentication bytes disappear during unknown while support evidence stays", async () => {
  const support = await fixture({ submission: "unknown" });
  const auth = await fixture({ submission: "unknown", purpose: "transactional" });
  const now = new Date(Date.now() + EMAIL_CONTENT_RETENTION_MS + 1000);
  await runEmailRetention({ now });
  expect((await readMessage(support.id))?.bodyState).toBe("ready");
  expect(await env.R2_BUCKET.get(support.preparedKey!)).not.toBeNull();
  expect(await readMessage(auth.id)).toMatchObject({ bodyState: "expired", submission: "unknown", activeAttemptToken: "original-claim" });
  expect(await env.R2_BUCKET.get(auth.preparedKey!)).toBeNull();
});

test("stale claim recovery never makes a send pending and the original late result may settle", async () => {
  const message = await fixture({ submission: "sending" });
  await getDB().insert(attempts).values({ messageId: message.id, attemptNo: 1, claimToken: "original-claim", startedAt: new Date(), outcome: "sending" });
  await getDB().update(messages).set({ updatedAt: new Date(Date.now() - EMAIL_UNKNOWN_AFTER_MS - 1000) }).where(eq(messages.id, message.id));
  await recoverEmailWork();
  expect(await readMessage(message.id)).toMatchObject({ submission: "unknown", workKind: null });
  await finishOutboundAttempt({
    messageId: message.id, claimToken: "original-claim", outcome: "accepted", submission: "accepted",
    providerMessageId: "late-provider-result", failureCode: null, attemptErrorCode: null, retryAt: null, now: new Date(),
  });
  expect(await readMessage(message.id)).toMatchObject({ submission: "accepted", providerMessageId: "late-provider-result", sendGeneration: 1 });
});

test("mail orphan sweep leaves referenced, young and unrelated CMS objects intact", async () => {
  const message = await fixture({ submission: "unknown" });
  const orphan = `${EMAIL_R2_PREFIX}test/orphan`;
  await env.R2_BUCKET.put(orphan, "orphan");
  await env.R2_BUCKET.put("cms-images/lifecycle-test", "cms");
  await runEmailRetention({ now: new Date() });
  expect(await env.R2_BUCKET.get(orphan)).not.toBeNull();
  await runEmailRetention({ now: new Date(Date.now() + EMAIL_ORPHAN_MIN_AGE_MS + 1000) });
  expect(await env.R2_BUCKET.get(orphan)).toBeNull();
  expect(await env.R2_BUCKET.get(message.preparedKey!)).not.toBeNull();
  expect(await env.R2_BUCKET.get("cms-images/lifecycle-test")).not.toBeNull();
  await env.R2_BUCKET.delete("cms-images/lifecycle-test");
});

async function fixture({ submission = "accepted", purpose = "support", providerMessageId = null }: { submission?: EmailSubmission; purpose?: "support" | "transactional"; providerMessageId?: string | null }) {
  const key = `${EMAIL_R2_PREFIX}test/${crypto.randomUUID()}/prepared.json`;
  await env.R2_BUCKET.put(key, JSON.stringify({ text: "private fixture" }));
  const [message] = await getDB().insert(messages).values({ mailboxKey: "support", direction: "outbound", purpose, activityType: purpose === "support" ? "support-contact" : "password-reset", recipientAddress: "recipient@example.org", preparedKey: key, bodyState: "ready", submission, delivery: "unobserved", providerMessageId, contentExpiresAt: new Date(Date.now() + EMAIL_CONTENT_RETENTION_MS), activeAttemptToken: "original-claim", sendGeneration: 1 }).returning();
  return message;
}

function readMessage(messageId: string) {
  return getDB().select().from(messages).where(eq(messages.id, messageId)).get();
}

function deliveryEvent(type: EmailProviderEvent["type"]): EmailProviderEvent {
  return { accountId: "test-account", subscriptionId: "test-subscription", domain: "example.org", schemaVersion: 1, eventId: crypto.randomUUID(), providerMessageId: `provider-${crypto.randomUUID()}`, recipient: "recipient@example.org", occurredAt: new Date().toISOString(), type, terminal: type !== "deferred", reasonCode: null };
}
