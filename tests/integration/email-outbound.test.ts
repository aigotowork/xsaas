import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
/** @aiPurpose Verifies durable mail admission, claim races and lost results on real workerd D1/R2. */
import { env } from "cloudflare:workers";
import { count, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { emailAttemptTable, emailConversationTable, emailDeliveryEventTable, emailMessageTable, emailRequestTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { SendEmailInput } from "@xsaas/saas-server/modules/email/index.ts";
import { PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS } from "@xsaas/app/config/constants.ts";
import { EMAIL_ACTIVITY_WINDOW_MS, EMAIL_UNKNOWN_AFTER_MS } from "@xsaas/saas-server/modules/email/constants.ts";

const runtime = vi.hoisted(() => ({ local: false, db: undefined as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> | undefined, transport: vi.fn(), from: "sender@example.org", replyTo: "help@example.org" }));

import { createEmailFixture } from "./helpers/email-service";
function fixture() {
  return createEmailFixture({ db: runtime.db, simulated: runtime.local, transport: runtime.transport, config: { from: runtime.from, fromName: "Test", replyTo: runtime.replyTo, accountId: "test-account" } });
}
const sendEmail: ReturnType<typeof createEmailFixture>["service"]["sender"]["sendEmail"] = (input) => fixture().service.sender.sendEmail(input);
const findEmailRequest: ReturnType<typeof createEmailFixture>["service"]["sender"]["findEmailRequest"] = (input) => fixture().service.sender.findEmailRequest(input);
const replyToEmail: ReturnType<typeof createEmailFixture>["service"]["sender"]["replyToEmail"] = (input) => fixture().service.sender.replyToEmail(input);
const submitTransactionalEmail: ReturnType<typeof createEmailFixture>["service"]["transactional"]["submitTransactionalEmail"] = (input) => fixture().service.transactional.submitTransactionalEmail(input);
const dispatchEmail: ReturnType<typeof createEmailFixture>["service"]["worker"]["dispatchEmail"] = (input) => fixture().service.worker.dispatchEmail(input);
const getEmailReceipt: ReturnType<typeof createEmailFixture>["service"]["reader"]["getEmailReceipt"] = (input) => fixture().service.reader.getEmailReceipt(input);
const getEmailAttempts: ReturnType<typeof createEmailFixture>["service"]["reader"]["getEmailAttempts"] = (input) => fixture().service.reader.getEmailAttempts(input);
const listEmailActivity: ReturnType<typeof createEmailFixture>["service"]["reader"]["listEmailActivity"] = (input) => fixture().service.reader.listEmailActivity(input);
const claimOutboundAttempt: ReturnType<typeof createEmailFixture>["repo"]["claimOutboundAttempt"] = (input) => fixture().repo.claimOutboundAttempt(input);
const finishOutboundAttempt: ReturnType<typeof createEmailFixture>["repo"]["finishOutboundAttempt"] = (input) => fixture().repo.finishOutboundAttempt(input);
const readOutboundMessage: ReturnType<typeof createEmailFixture>["repo"]["findMessage"] = (input) => fixture().repo.findMessage(input);
const getEmailMessage: ReturnType<typeof createEmailFixture>["service"]["reader"]["getEmailMessage"] = (input) => fixture().service.reader.getEmailMessage(input);

beforeEach(async () => {
  vi.restoreAllMocks();
  runtime.db = getDB();
  runtime.local = false;
  runtime.replyTo = "help@example.org";
  runtime.transport.mockReset().mockResolvedValue({ kind: "accepted", providerMessageId: `provider-${crypto.randomUUID()}` });
  await db().delete(emailDeliveryEventTable);
  await db().delete(emailAttemptTable);
  await db().delete(emailRequestTable);
  await db().delete(emailMessageTable);
  await db().delete(emailConversationTable);
});

describe("durable outbound acceptance on real D1 and R2", () => {
  test("same-key concurrency commits one request, message and conversation with generated IDs", async () => {
    const input = command();
    const [first, second] = await Promise.all([sendEmail(input), sendEmail(input)]);
    expect(first.receipt.messageId).toBe(second.receipt.messageId);
    expect([first.disposition, second.disposition].sort()).toEqual(["created", "replayed"]);
    expect(await counts()).toEqual({ requests: 1, messages: 1, conversations: 1, attempts: 0 });
    const message = await readOutboundMessage({ messageId: first.receipt.messageId });
    expect(message?.id).toMatch(/^emsg_/);
    expect((await env.R2_BUCKET.get(message!.bodyKey!))!.httpMetadata?.contentType).toContain("text/plain");
    expect(await (await env.R2_BUCKET.get(message!.bodyKey!))!.text()).toBe(input.content.text);
    expect(message?.bodyKey).not.toBe(message?.preparedKey);
    expect(await getEmailMessage({ messageId: message!.id })).toMatchObject({ text: input.content.text, headerFrom: runtime.from, receipt: { messageId: message!.id } });
  });

  test("same key with different original intent conflicts without partial records", async () => {
    const input = command();
    const results = await Promise.allSettled([sendEmail(input), sendEmail({ ...input, content: { ...input.content, text: "different" } })]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "EMAIL_REQUEST_CONFLICT" } });
    expect(await counts()).toEqual({ requests: 1, messages: 1, conversations: 1, attempts: 0 });
  });

  test("user email changes and later unverification do not alter replayed intent", async () => {
    const [user] = await db().insert(userTable).values({ email: `first-${crypto.randomUUID()}@example.org`, emailVerified: true, emailVerifiedAt: new Date(), firstName: "Recipient" }).returning();
    const input = { ...command(), recipient: { kind: "user", userId: user.id } as const };
    const first = await sendEmail(input);
    await db().update(userTable).set({ email: `changed-${crypto.randomUUID()}@example.org`, emailVerified: null }).where(eq(userTable.id, user.id));
    expect((await sendEmail(input)).receipt.messageId).toBe(first.receipt.messageId);
    expect((await readOutboundMessage({ messageId: first.receipt.messageId }))?.recipientAddress).toBe(user.email);
    await expect(sendEmail({ ...input, requestKey: crypto.randomUUID() })).rejects.toMatchObject({ code: "EMAIL_RECIPIENT_NOT_FOUND" });
  });

  test("lost acceptance response and queue failures preserve a recoverable receipt", async () => {
    const client = db().$client;
    const original = client.batch.bind(client);
    vi.spyOn(client, "batch").mockImplementationOnce(async (statements) => { await original(statements); throw new Error("lost response"); });
    const input = command();
    const accepted = await sendEmail(input);
    expect(accepted.disposition).toBe("replayed");
    expect(await findEmailRequest(input)).toEqual({ state: "found", receipt: accepted.receipt });
    vi.restoreAllMocks();
    vi.spyOn(env.SCHEDULER_QUEUE, "send").mockRejectedValueOnce(new Error("queue unavailable"));
    const pending = await sendEmail(command());
    expect(pending.receipt.queue).toBe("pending");
    expect((await readOutboundMessage({ messageId: pending.receipt.messageId }))?.workKind).toBe("send");
  });

  test("R2 or D1 admission failure never claims acceptance", async () => {
    vi.spyOn(env.R2_BUCKET, "put").mockRejectedValueOnce(new Error("R2 unavailable"));
    await expect(sendEmail(command())).rejects.toMatchObject({ code: "EMAIL_STORAGE_UNAVAILABLE", message: "Server.mailOutbound.unavailable" });
    expect(await counts()).toEqual({ requests: 0, messages: 0, conversations: 0, attempts: 0 });
    vi.restoreAllMocks();
    vi.spyOn(db().$client, "batch").mockRejectedValueOnce(new Error("D1 unavailable"));
    await expect(sendEmail(command())).rejects.toMatchObject({ code: "EMAIL_STORAGE_UNAVAILABLE", message: "Server.mailOutbound.unavailable" });
    expect(await counts()).toEqual({ requests: 0, messages: 0, conversations: 0, attempts: 0 });
  });

  test("retired credentials retain original IDs and never rebuild mail", async () => {
    const input = command();
    const first = await sendEmail(input);
    await db().update(emailRequestTable).set({ retiredAt: new Date(), preparedKey: null }).where(eq(emailRequestTable.originalMessageId, first.receipt.messageId));
    expect(await findEmailRequest(input)).toMatchObject({ state: "retired", messageId: first.receipt.messageId });
    await expect(sendEmail(input)).rejects.toMatchObject({ code: "EMAIL_CONTENT_EXPIRED", message: "Server.mailOutbound.retired" });
    expect((await counts()).messages).toBe(1);
  });

  test("transactional expiry is absolute and authentication content stays out of activity and support body", async () => {
    runtime.replyTo = "";
    const input = { ...command(), payload: { to: "recipient@example.org", template: "password-reset", locale: "en", data: { resetToken: "private-reset-token", username: "Recipient" } } as const, contentExpiresAt: new Date(Date.now() + 60_000).toISOString() };
    const accepted = await submitTransactionalEmail(input);
    const message = await readOutboundMessage({ messageId: accepted.receipt.messageId });
    expect(message).toMatchObject({ purpose: "transactional", bodyKey: null, subject: null, contentExpiresAt: new Date(input.contentExpiresAt) });
    await expect(getEmailMessage({ messageId: message!.id })).rejects.toMatchObject({ code: "EMAIL_FORBIDDEN" });
    const activityEnd = Date.now() + 1000;
    const activity = await listEmailActivity({ cursor: null, limit: 50, type: null, submission: null, delivery: null, createdAfter: new Date(activityEnd - EMAIL_ACTIVITY_WINDOW_MS).toISOString(), createdBefore: new Date(activityEnd).toISOString() });
    expect(JSON.stringify(activity)).not.toContain("private-reset-token");
    expect(JSON.stringify(activity)).not.toContain("recipient@example.org");
    await expect(submitTransactionalEmail({ ...input, requestKey: crypto.randomUUID(), contentExpiresAt: new Date(Date.now() - 1).toISOString() })).rejects.toMatchObject({ code: "EMAIL_CONTENT_EXPIRED" });
    await db().update(emailMessageTable).set({ contentExpiresAt: new Date(Date.now() - 1) }).where(eq(emailMessageTable.id, message!.id));
    await dispatchEmail({ messageId: message!.id });
    expect(runtime.transport).not.toHaveBeenCalled();
    expect(await getEmailReceipt({ messageId: message!.id })).toMatchObject({ submission: "not-accepted", failureCode: "EMAIL_CONTENT_EXPIRED" });
  });

  test.each(["password-reset", "email-verification"] as const)("native %s callback durably accepts its original proof and returns void", async (template) => {
    const { source, requestKey, requestedAt } = command();
    const operation = { source, requestKey, requestedAt };
    const contentExpiresAt = new Date(Date.now() + 60_000).toISOString();
    const input = { email: "recipient@example.org", username: "Recipient", locale: "en" as const, operation, contentExpiresAt };
    const email = fixture().service.transactional;
    const completion = template === "password-reset"
      ? email.sendPasswordResetEmail({ ...input, resetToken: "original-native-proof" })
      : email.sendVerificationEmail({ ...input, verificationToken: "original-native-proof" });
    await expect(completion).resolves.toBeUndefined();
    const lookup = await findEmailRequest(operation);
    expect(lookup.state).toBe("found");
    if (lookup.state !== "found") {
      throw new Error("Native callback did not retain its original request");
    }
    const message = await readOutboundMessage({ messageId: lookup.receipt.messageId });
    expect(message).toMatchObject({ purpose: "transactional", activityType: template, bodyKey: null, contentExpiresAt: new Date(contentExpiresAt) });
    const prepared = await env.R2_BUCKET.get(message!.preparedKey!);
    expect(await prepared!.text()).toContain("original-native-proof");
    expect(runtime.transport).not.toHaveBeenCalled();
  });

  test("local simulation creates no pending send and emits only the guarded transactional log", async () => {
    runtime.local = true;
    const log = vi.spyOn(console, "warn").mockImplementation(() => {});
    const accepted = await submitTransactionalEmail({ ...command(), contentExpiresAt: new Date(Date.now() + 60_000).toISOString(), payload: { to: "local@example.org", template: "email-verification", locale: "en", data: { verificationToken: "local-token", username: "Local" } } });
    expect(accepted.receipt).toMatchObject({ submission: "simulated", delivery: "unobserved", providerMessageId: null });
    expect(log).toHaveBeenCalledWith(expect.stringContaining("=== email-verification email - logged, not sent (localhost) ==="));
    expect((await readOutboundMessage({ messageId: accepted.receipt.messageId }))?.workKind).toBeNull();
    await dispatchEmail({ messageId: accepted.receipt.messageId });
    expect(runtime.transport).not.toHaveBeenCalled();
  });

  test("activity uses a bounded half-open window and token lifetime cannot extend past its original request", async () => {
    const first = await sendEmail(command());
    const second = await sendEmail(command());
    const before = Date.now();
    const after = before - 1000;
    await db().update(emailMessageTable).set({ createdAt: new Date(after) }).where(eq(emailMessageTable.id, first.receipt.messageId));
    await db().update(emailMessageTable).set({ createdAt: new Date(before) }).where(eq(emailMessageTable.id, second.receipt.messageId));
    const query = { cursor: null, limit: 50, type: null, submission: null, delivery: null, createdAfter: new Date(after).toISOString(), createdBefore: new Date(before).toISOString() };
    expect((await listEmailActivity(query)).items.map((item) => item.receipt.messageId)).toEqual([first.receipt.messageId]);
    await expect(listEmailActivity({ ...query, createdAfter: query.createdBefore })).rejects.toMatchObject({ code: "EMAIL_INPUT_INVALID" });
    await expect(listEmailActivity({ ...query, createdAfter: new Date(before - EMAIL_ACTIVITY_WINDOW_MS - 1).toISOString() })).rejects.toMatchObject({ code: "EMAIL_INPUT_INVALID" });
    const input = command();
    await expect(submitTransactionalEmail({ ...input, contentExpiresAt: new Date(Date.parse(input.requestedAt) + PASSWORD_RESET_TOKEN_EXPIRATION_SECONDS * 1000 + 1).toISOString(),
      payload: { to: "recipient@example.org", template: "password-reset", locale: "en", data: { resetToken: "bounded-secret", username: "Recipient" } } })).rejects.toMatchObject({ code: "EMAIL_CONTENT_EXPIRED" });
  });

  test("reply reuses a ready conversation and plus token with genuine RFC headers", async () => {
    const [conversation] = await db().insert(emailConversationTable).values({ mailboxKey: "support", externalAddress: "external@example.org", lastActivityAt: new Date() }).returning();
    const [inbound] = await db().insert(emailMessageTable).values({ mailboxKey: "support", direction: "inbound", purpose: "support", conversationId: conversation.id,
      bodyState: "ready", replyAddress: "external@example.org", subject: "Question", rfcMessageId: "<inbound@example.org>", contentExpiresAt: new Date(Date.now() + 60_000) }).returning();
    const accepted = await replyToEmail({ ...command(), inboundMessageId: inbound.id, text: "Reply" });
    const outbound = await readOutboundMessage({ messageId: accepted.receipt.messageId });
    expect(outbound).toMatchObject({ conversationId: conversation.id, subject: "Re: Question", inReplyTo: inbound.rfcMessageId, replyAddress: `help+${conversation.replyToken}@example.org` });
    await dispatchEmail({ messageId: accepted.receipt.messageId });
    expect(runtime.transport).toHaveBeenCalledWith(expect.objectContaining({ from: { email: runtime.from, name: "Test" }, headers: { "In-Reply-To": inbound.rfcMessageId, References: inbound.rfcMessageId } }));
    expect(runtime.transport.mock.calls[0][0].headers).not.toHaveProperty("Message-ID");
  });
});

describe("irreversible transport claims", () => {
  test("attempt insertion failure rolls back the message claim in the same D1 batch", async () => {
    const first = await sendEmail(command());
    const second = await sendEmail(command());
    const claimToken = "existing-attempt-token";
    const now = new Date();
    expect(await claimOutboundAttempt({ messageId: first.receipt.messageId, sendGeneration: 0, claimToken, now })).not.toBeNull();
    await expect(claimOutboundAttempt({ messageId: second.receipt.messageId, sendGeneration: 0, claimToken, now })).rejects.toThrow();
    expect(await readOutboundMessage(second.receipt)).toMatchObject({ submission: "pending", sendGeneration: 0, activeAttemptToken: null });
    expect(await getEmailAttempts(second.receipt)).toEqual({ items: [] });
    expect((await counts()).attempts).toBe(1);
    expect(runtime.transport).not.toHaveBeenCalled();
  });

  test("zero-row claim creates no losing attempt and only one consumer sends", async () => {
    const { receipt } = await sendEmail(command());
    await Promise.all([dispatchEmail(receipt), dispatchEmail(receipt)]);
    expect(runtime.transport).toHaveBeenCalledTimes(1);
    expect((await counts()).attempts).toBe(1);
    expect(await getEmailReceipt(receipt)).toMatchObject({ submission: "accepted", delivery: "unobserved" });
  });

  test("claim followed by process loss becomes unknown and does not reacquire SMTP rights", async () => {
    const { receipt } = await sendEmail(command());
    const message = await readOutboundMessage(receipt);
    const claimToken = "original-claim-token";
    const claim = await claimOutboundAttempt({ messageId: message!.id, sendGeneration: message!.sendGeneration, claimToken, now: new Date() });
    expect(claim).not.toBeNull();
    await db().update(emailMessageTable).set({ updatedAt: new Date(Date.now() - EMAIL_UNKNOWN_AFTER_MS - 1000) }).where(eq(emailMessageTable.id, receipt.messageId));
    await dispatchEmail(receipt);
    await dispatchEmail(receipt);
    expect(runtime.transport).not.toHaveBeenCalled();
    expect(await getEmailReceipt(receipt)).toMatchObject({ submission: "unknown", failureCode: "EMAIL_ATTEMPT_LOST" });
    await finishOutboundAttempt({
      messageId: receipt.messageId, claimToken, outcome: "accepted", submission: "accepted",
      providerMessageId: "late-provider-id", failureCode: null, attemptErrorCode: null, retryAt: null, now: new Date(),
    });
    expect(await getEmailReceipt(receipt)).toMatchObject({ submission: "accepted", providerMessageId: "late-provider-id" });
    expect((await getEmailAttempts(receipt)).items).toHaveLength(1);
  });

  test("provider acceptance followed by result-write loss remains locked and never resends", async () => {
    const { receipt } = await sendEmail(command());
    const client = db().$client;
    const original = client.batch.bind(client);
    vi.spyOn(client, "batch").mockImplementationOnce(original).mockRejectedValueOnce(new Error("result write lost"));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    await dispatchEmail(receipt);
    expect(runtime.transport).toHaveBeenCalledTimes(1);
    expect(await getEmailReceipt(receipt)).toMatchObject({ submission: "sending" });
    vi.restoreAllMocks();
    await db().update(emailMessageTable).set({ updatedAt: new Date(Date.now() - EMAIL_UNKNOWN_AFTER_MS - 1000) }).where(eq(emailMessageTable.id, receipt.messageId));
    await dispatchEmail(receipt);
    expect(await getEmailReceipt(receipt)).toMatchObject({ submission: "unknown" });
    await dispatchEmail(receipt);
    expect(runtime.transport).toHaveBeenCalledTimes(1);
    expect(log).toHaveBeenCalled();
  });

  test("ambiguous transport errors persist unknown while explicit refusal retries up to the cap", async () => {
    runtime.transport.mockResolvedValueOnce({ kind: "unknown", code: "EMAIL_TRANSPORT_UNKNOWN" });
    const unknown = await sendEmail(command());
    await dispatchEmail(unknown.receipt);
    await dispatchEmail(unknown.receipt);
    expect(runtime.transport).toHaveBeenCalledTimes(1);
    runtime.transport.mockResolvedValue({ kind: "not-accepted", code: "E_RATE_LIMIT_EXCEEDED", retryAfterSeconds: 60 });
    const rejected = await sendEmail(command());
    for (let attempt = 0; attempt < 5; attempt++) {
      await dispatchEmail(rejected.receipt);
      const row = await readOutboundMessage(rejected.receipt);
      if (attempt < 4) {
        expect(row!.nextWorkAt!.getTime()).toBeGreaterThanOrEqual(Date.now() + 59_000);
        await db().update(emailMessageTable).set({ nextWorkAt: new Date(Date.now() - 1) }).where(eq(emailMessageTable.id, row!.id));
      }
    }
    await dispatchEmail(rejected.receipt);
    expect(runtime.transport).toHaveBeenCalledTimes(6);
    expect(await getEmailReceipt(rejected.receipt)).toMatchObject({ submission: "not-accepted", failureCode: "EMAIL_ATTEMPTS_EXHAUSTED" });
    expect((await getEmailAttempts(rejected.receipt)).items).toHaveLength(5);
  });
});

function db() {
  return runtime.db!;
}
function command(): SendEmailInput {
  return { source: { kind: "feedback", id: crypto.randomUUID() }, requestKey: crypto.randomUUID(), requestedAt: new Date().toISOString(), recipient: { kind: "external", address: "external@example.org" }, content: { subject: "Subject", text: "Plain text" } };
}
async function counts() {
  const [requests, messages, conversations, attempts] = await Promise.all([
    db().select({ value: count() }).from(emailRequestTable), db().select({ value: count() }).from(emailMessageTable),
    db().select({ value: count() }).from(emailConversationTable), db().select({ value: count() }).from(emailAttemptTable),
  ]);
  return { requests: requests[0].value, messages: messages[0].value, conversations: conversations[0].value, attempts: attempts[0].value };
}
