/** Real, isolated D1/R2 proofs for durable ingress, generation CAS and private support reads. */
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { emailAttachmentTable as attachments, emailAttemptTable, emailConversationTable as conversations, emailDeliveryEventTable, emailMessageTable as messages, emailRequestTable } from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { EMAIL_CONTENT_RETENTION_MS, EMAIL_MAX_MIME_DEPTH, EMAIL_PARSE_LEASE_MS, EMAIL_RAW_MAX_BYTES } from "@xsaas/saas-server/modules/email/constants.ts";





import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";


import { createEmailFixture } from "./helpers/email-service";
const recoverEmailWork: ReturnType<typeof createEmailFixture>["service"]["maintenance"]["recoverEmailWork"] = (input) => createEmailFixture().service.maintenance.recoverEmailWork(input);
const sendEmail: ReturnType<typeof createEmailFixture>["service"]["sender"]["sendEmail"] = (input) => createEmailFixture().service.sender.sendEmail(input);
const ingestEmail: ReturnType<typeof createEmailFixture>["service"]["receiver"]["ingestEmail"] = (input) => createEmailFixture().service.receiver.ingestEmail(input);
const parseInboundEmail: ReturnType<typeof createEmailFixture>["service"]["worker"]["parseInboundEmail"] = (input) => createEmailFixture().service.worker.parseInboundEmail(input);
const getEmailConversation: ReturnType<typeof createEmailFixture>["service"]["reader"]["getEmailConversation"] = (input) => createEmailFixture().service.reader.getEmailConversation(input);
const getEmailMessage: ReturnType<typeof createEmailFixture>["service"]["reader"]["getEmailMessage"] = (input) => createEmailFixture().service.reader.getEmailMessage(input);
const listEmailConversations: ReturnType<typeof createEmailFixture>["service"]["reader"]["listEmailConversations"] = (input) => createEmailFixture().service.reader.listEmailConversations(input);
const openEmailContent: ReturnType<typeof createEmailFixture>["service"]["reader"]["openEmailContent"] = (input) => createEmailFixture().service.reader.openEmailContent(input);

beforeEach(async () => {
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS reject_inbound_fixture").run();
  await env.D1_DB.prepare("DROP TRIGGER IF EXISTS replace_parse_fixture").run();
  const db = getDB();
  await db.batch([
    db.delete(emailDeliveryEventTable), db.delete(emailAttemptTable), db.delete(emailRequestTable),
    db.delete(attachments), db.delete(messages), db.delete(conversations),
  ]);
});

test("unregistered sender persists complete raw, decoded body, binary attachment and inbox projection", async () => {
  const raw = multipart();
  const receipt = await ingest({ raw });
  expect(receipt.disposition).toBe("stored");
  const rawContent = await openEmailContent({ messageId: receipt.messageId, content: { kind: "raw" } });
  expect(await new Response(rawContent.stream).text()).toBe(raw);
  expect(await parseInboundEmail(receipt)).toEqual({ state: "completed" });
  const view = await getEmailMessage(receipt);
  expect(view).toMatchObject({ bodyState: "ready", text: "Hello support", matchedUserId: null, receipt: null, headerFrom: "visitor@example.net" });
  expect(view.attachments).toHaveLength(1);
  const attachment = await openEmailContent({ messageId: view.messageId, content: { kind: "attachment", attachmentId: view.attachments[0].id } });
  expect(new Uint8Array(await new Response(attachment.stream).arrayBuffer())).toEqual(Uint8Array.of(0, 255, 128));
  expect(JSON.stringify(view)).not.toContain("mail/inbound/");
  const inbox = await listEmailConversations({ cursor: null, limit: 5, attentionOnly: true });
  expect(inbox.items).toMatchObject([{ conversationId: view.conversationId, externalAddress: "visitor@example.net", needsAttention: true }]);
  expect((await getEmailConversation({ conversationId: view.conversationId, cursor: null, limit: 5 })).items).toHaveLength(1);
});

test("concurrent byte-identical arrivals produce one message/conversation; reused RFC IDs preserve different bytes", async () => {
  const raw = "Message-ID: <same@example.net>\r\n\r\nfirst";
  const receipts = await Promise.all([ingest({ raw }), ingest({ raw }), ingest({ raw })]);
  expect(new Set(receipts.map((receipt) => receipt.messageId)).size).toBe(1);
  expect(await getDB().select().from(messages)).toHaveLength(1);
  expect(await getDB().select().from(conversations)).toHaveLength(1);
  const changed = await ingest({ raw: raw.replace("first", "second") });
  expect(changed.messageId).not.toBe(receipts[0].messageId);
  expect(await getDB().select().from(messages)).toHaveLength(2);
});

test("unknown plus detail is accepted; a matching contact and token merge only after parsing", async () => {
  const first = await ingest({ raw: "From: visitor@example.net\r\n\r\nfirst" });
  await parseInboundEmail(first);
  const [conversation] = await getDB().select().from(conversations).where(eq(conversations.id, first.conversationId));
  const reply = await ingest({ raw: "From: visitor@example.net\r\n\r\nreply", envelopeTo: plus(conversation.replyToken) });
  expect(reply.conversationId).not.toBe(first.conversationId);
  await parseInboundEmail(reply);
  expect((await getEmailMessage(reply)).conversationId).toBe(first.conversationId);
  const unknown = await ingest({ raw: "From: visitor@example.net\r\n\r\nunknown", envelopeTo: plus("UnknownDetail") });
  await parseInboundEmail(unknown);
  expect((await getEmailMessage(unknown)).conversationId).toBe(unknown.conversationId);
  const incompatible = await ingest({ raw: "From: someoneelse@example.net\r\n\r\nother", envelopeTo: plus(conversation.replyToken) });
  await parseInboundEmail(incompatible);
  expect((await getEmailMessage(incompatible)).conversationId).toBe(incompatible.conversationId);
});

test("plus token case remains significant in deduplication and unmatched details remain separate", async () => {
  const raw = "\r\nidentical";
  expect((await ingest({ raw, envelopeTo: plus("DetailA") })).messageId).not.toBe((await ingest({ raw, envelopeTo: plus("detaila") })).messageId);
});

test.each([true, false, null])("account matching requires verified=%s and never grants a receipt or identity", async (emailVerified) => {
  const email = `${createRandomId().toLowerCase()}@example.net`;
  const [user] = await getDB().insert(userTable).values({ email, emailVerified, emailVerifiedAt: emailVerified ? new Date() : null, role: "user" }).returning();
  const receipt = await ingest({ raw: `From: ${email}\r\n\r\naccount match` });
  await parseInboundEmail(receipt);
  const view = await getEmailMessage(receipt);
  expect(view.matchedUserId).toBe(emailVerified ? user.id : null);
  expect(view.receipt).toBeNull();
  expect(view).not.toHaveProperty("role");
});

test("missing From/Message-ID persists and ambiguous Reply-To suppresses automatic replies", async () => {
  const missing = await ingest({ raw: "Content-Type: text/plain\r\n\r\nno headers" });
  await parseInboundEmail(missing);
  expect(await getEmailMessage(missing)).toMatchObject({ bodyState: "ready", headerFrom: null });
  const ambiguous = await ingest({ raw: "From: visitor@example.net\r\nReply-To: one@example.net, two@example.net\r\n\r\nambiguous" });
  await parseInboundEmail(ambiguous);
  expect(await getEmailMessage(ambiguous)).toMatchObject({ replyAddress: null });
});

test("failed D1 reception rolls back the conversation and never reports a stored message", async () => {
  await env.D1_DB.prepare("CREATE TRIGGER reject_inbound_fixture BEFORE INSERT ON email_message BEGIN SELECT RAISE(ABORT, 'fixture failure'); END").run();
  await expect(ingest({ raw: "\r\nnot durable" })).rejects.toThrow();
  expect(await getDB().select().from(messages)).toHaveLength(0);
  expect(await getDB().select().from(conversations)).toHaveLength(0);
  await env.D1_DB.prepare("DROP TRIGGER reject_inbound_fixture").run();
  expect((await ingest({ raw: "\r\nnot durable" })).disposition).toBe("stored");
});

test("raw loss blocks a duplicate success and parsing failure preserves the receipt", async () => {
  const receipt = await ingest({ raw: "\r\nraw goes missing" });
  const [message] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  if (!message.rawKey) {
    throw new Error("fixture raw missing");
  }
  await env.R2_BUCKET.delete(message.rawKey);
  await expect(ingest({ raw: "\r\nraw goes missing" })).rejects.toMatchObject({ code: "EMAIL_STORAGE_UNAVAILABLE" });
  expect(await parseInboundEmail(receipt)).toEqual({ state: "failed" });
  expect(await getEmailMessage(receipt)).toMatchObject({ bodyState: "parse-failed", text: null });
});

test("active lease holds work; expired lease is reclaimed without send side effects", async () => {
  const receipt = await ingest({ raw: multipart() });
  await getDB().update(messages).set({ parseLeaseUntil: new Date(Date.now() + EMAIL_PARSE_LEASE_MS) }).where(eq(messages.id, receipt.messageId));
  expect(await parseInboundEmail(receipt)).toEqual({ state: "held" });
  await getDB().update(messages).set({ parseLeaseUntil: new Date(Date.now() - 1) }).where(eq(messages.id, receipt.messageId));
  expect(await parseInboundEmail(receipt)).toEqual({ state: "completed" });
  expect(await getDB().select().from(emailAttemptTable)).toHaveLength(0);
});

test("zero-row stale CAS preserves the winner generation and all conversation projections", async () => {
  const receipt = await ingest({ raw: multipart() });
  await parseInboundEmail(receipt);
  const [winner] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  const winnerParts = await getDB().select().from(attachments).where(eq(attachments.messageId, receipt.messageId));
  await getDB().update(messages).set({ bodyState: "pending", parseAttempts: 0 }).where(eq(messages.id, receipt.messageId));
  await env.D1_DB.prepare(`CREATE TRIGGER replace_parse_fixture AFTER UPDATE OF parseLeaseUntil ON email_message
    WHEN new.parseLeaseUntil IS NOT NULL BEGIN UPDATE email_message SET bodyState = 'ready', parseLeaseUntil = NULL,
    parseAttempts = new.parseAttempts + 1 WHERE id = new.id; END`).run();
  expect(await parseInboundEmail(receipt)).toEqual({ state: "held" });
  const [after] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  expect(after.bodyGeneration).toBe(winner.bodyGeneration);
  expect(after.bodyKey).toBe(winner.bodyKey);
  expect(await getDB().select().from(attachments).where(eq(attachments.messageId, receipt.messageId))).toEqual(winnerParts);
});

test("transactional body/raw is forbidden even with a real private R2 object", async () => {
  const key = `mail/fixture/${createRandomId()}/secret`;
  await env.R2_BUCKET.put(key, "authentication-token");
  const [message] = await getDB().insert(messages).values({ mailboxKey: "support", purpose: "transactional", direction: "outbound", rawKey: key, bodyKey: key, bodyState: "ready", contentExpiresAt: new Date(Date.now() + EMAIL_CONTENT_RETENTION_MS) }).returning();
  await expect(getEmailMessage({ messageId: message.id })).rejects.toMatchObject({ code: "EMAIL_FORBIDDEN" });
  await expect(openEmailContent({ messageId: message.id, content: { kind: "raw" } })).rejects.toMatchObject({ code: "EMAIL_FORBIDDEN" });
});

test("HTML-only messages remain downloadable and have an explicit empty text projection", async () => {
  const receipt = await ingest({ raw: "Content-Type: text/html\r\n\r\n<h1>HTML only</h1>" });
  await parseInboundEmail(receipt);
  expect(await getEmailMessage(receipt)).toMatchObject({ bodyState: "ready", text: "" });
  const raw = await openEmailContent({ messageId: receipt.messageId, content: { kind: "raw" } });
  expect(await new Response(raw.stream).text()).toContain("<h1>HTML only</h1>");
});

test("hint bypass cannot admit more than the actual raw-byte cap", async () => {
  const oversized = new ReadableStream<Uint8Array>({ start(controller) { controller.enqueue(new Uint8Array(EMAIL_RAW_MAX_BYTES + 1)); controller.close(); } });
  await expect(ingestEmail({ envelopeFrom: null, envelopeTo: mailbox(), receivedAt: new Date().toISOString(), rawBytesHint: 1, raw: oversized })).rejects.toMatchObject({ code: "EMAIL_CONTENT_TOO_LARGE" });
  expect(await getDB().select().from(messages)).toHaveLength(0);
});

test("generation-scoped attachment reads reject unrelated IDs and expired content", async () => {
  const receipt = await ingest({ raw: multipart() });
  await parseInboundEmail(receipt);
  await expect(openEmailContent({ messageId: receipt.messageId, content: { kind: "attachment", attachmentId: "unrelated" } })).rejects.toMatchObject({ code: "EMAIL_NOT_FOUND" });
  await getDB().update(messages).set({ contentExpiresAt: new Date(Date.now() - 1) }).where(and(eq(messages.id, receipt.messageId), eq(messages.bodyState, "ready")));
  await expect(openEmailContent({ messageId: receipt.messageId, content: { kind: "raw" } })).rejects.toMatchObject({ code: "EMAIL_CONTENT_EXPIRED" });
  expect(await getEmailMessage(receipt)).toMatchObject({ bodyState: "expired", text: null, attachments: [] });
});

test("Queue wakeup failure retains durable parse work and recovery dispatches it", async () => {
  const queue = vi.spyOn(env.SCHEDULER_QUEUE, "send").mockRejectedValueOnce(new Error("queue unavailable"));
  let receipt;
  try {
    receipt = await ingest({ raw: "\r\nqueue failure" });
  } finally {
    queue.mockRestore();
  }
  const [pending] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  expect(pending).toMatchObject({ workKind: "parse", bodyState: "pending", dispatchCount: 0 });
  expect(await recoverEmailWork()).toMatchObject({ dispatched: 1 });
  const [dispatched] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  expect(dispatched.dispatchCount).toBe(1);
});

test("R2 derived write failure preserves raw and publishes no incomplete attachment generation", async () => {
  const receipt = await ingest({ raw: multipart() });
  const put = vi.spyOn(env.R2_BUCKET, "put").mockRejectedValueOnce(new Error("derived storage unavailable"));
  try {
    expect(await parseInboundEmail(receipt)).toEqual({ state: "failed" });
  } finally {
    put.mockRestore();
  }
  expect(await getEmailMessage(receipt)).toMatchObject({ bodyState: "parse-failed", text: null, attachments: [] });
  const raw = await openEmailContent({ messageId: receipt.messageId, content: { kind: "raw" } });
  expect(await new Response(raw.stream).text()).toBe(multipart());
});

test("support outbound reads the display text without exposing the prepared sending snapshot", async () => {
  const text = "Manual support response";
  const admission = await sendEmail({
    source: { kind: "inbound-fixture", id: createRandomId() }, requestKey: createRandomId(), requestedAt: new Date().toISOString(),
    recipient: { kind: "external", address: "visitor@example.net" }, content: { subject: "Support reply", text },
  });
  const view = await getEmailMessage({ messageId: admission.receipt.messageId });
  expect(view).toMatchObject({ direction: "outbound", text, bodyState: "ready", receipt: { messageId: admission.receipt.messageId } });
  expect(view.text).not.toContain("schemaVersion");
});

test("inbox cursor remains stable across tied timestamps and conversation pages do not repeat messages", async () => {
  const first = await ingest({ raw: "From: visitor@example.net\r\n\r\npagination first" });
  const second = await ingest({ raw: "From: other@example.net\r\n\r\npagination second" });
  await getDB().update(conversations).set({ lastActivityAt: new Date(1_700_000_000_000) });
  const one = await listEmailConversations({ cursor: null, limit: 1, attentionOnly: false });
  const two = await listEmailConversations({ cursor: one.nextCursor, limit: 1, attentionOnly: false });
  expect(new Set([...one.items, ...two.items].map((item) => item.conversationId))).toEqual(new Set([first.conversationId, second.conversationId]));
  expect(two.nextCursor).toBeNull();
  await getDB().update(messages).set({ conversationId: first.conversationId, createdAt: new Date(1_700_000_000_000) });
  const pageOne = await getEmailConversation({ conversationId: first.conversationId, cursor: null, limit: 1 });
  const pageTwo = await getEmailConversation({ conversationId: first.conversationId, cursor: pageOne.nextCursor, limit: 1 });
  expect(new Set([...pageOne.items, ...pageTwo.items].map((item) => item.messageId))).toEqual(new Set([first.messageId, second.messageId]));
});

test("reference lookup stays within D1 bind limits and refuses ambiguous conversation matches", async () => {
  const first = await ingest({ raw: "From: visitor@example.net\r\nMessage-ID: <first@example.net>\r\n\r\nfirst" });
  await parseInboundEmail(first);
  const references = Array.from({ length: 99 }, (_, index) => `<${index}@example.net>`).concat("<first@example.net>");
  const reply = await ingest({ raw: `From: visitor@example.net\r\nReferences: ${references.join(" ")}\r\n\r\nreply` });
  await parseInboundEmail(reply);
  expect((await getEmailMessage(reply)).conversationId).toBe(first.conversationId);
  const second = await ingest({ raw: "From: visitor@example.net\r\nMessage-ID: <second@example.net>\r\n\r\nsecond" });
  await parseInboundEmail(second);
  const ambiguous = await ingest({ raw: "From: visitor@example.net\r\nReferences: <first@example.net> <second@example.net>\r\n\r\nambiguous" });
  await parseInboundEmail(ambiguous);
  expect((await getEmailMessage(ambiguous)).conversationId).toBe(ambiguous.conversationId);
});

test("parser nesting budget becomes a terminal parse failure while retaining the complete original", async () => {
  let raw = "Content-Type: text/plain\r\n\r\ninner body";
  for (let depth = 0; depth < EMAIL_MAX_MIME_DEPTH + 1; depth += 1) {
    raw = `Content-Type: multipart/mixed; boundary=nest${depth}\r\n\r\n--nest${depth}\r\n${raw}\r\n--nest${depth}--\r\n`;
  }
  const receipt = await ingest({ raw });
  expect(await parseInboundEmail(receipt)).toEqual({ state: "failed" });
  const [failed] = await getDB().select().from(messages).where(eq(messages.id, receipt.messageId));
  expect(failed).toMatchObject({ bodyState: "parse-failed", parseFailureCode: "EMAIL_PARSE_LIMIT", workKind: null });
  const original = await openEmailContent({ messageId: receipt.messageId, content: { kind: "raw" } });
  expect(await new Response(original.stream).text()).toBe(raw);
});

function mailbox(): string {
  const value = getServerConfig().email.replyTo;
  if (!value) {
    throw new Error("fixture mailbox not configured");
  }
  return value;
}

function plus(token: string): string {
  return mailbox().replace("@", `+${token}@`);
}

function ingest({ raw, envelopeTo = mailbox() }: { raw: string; envelopeTo?: string }) {
  return ingestEmail({ envelopeFrom: "visitor@example.net", envelopeTo, receivedAt: new Date().toISOString(), rawBytesHint: 0, raw: new Blob([raw]).stream() });
}

function multipart(): string {
  return "From: visitor@example.net\r\nSubject: Help\r\nMessage-ID: <fixture@example.net>\r\nContent-Type: multipart/mixed; boundary=bound\r\n\r\n--bound\r\nContent-Type: text/plain\r\n\r\nHello support\r\n--bound\r\nContent-Type: application/octet-stream\r\nContent-Disposition: attachment; filename=sample.bin\r\nContent-Transfer-Encoding: base64\r\n\r\nAP+A\r\n--bound--\r\n";
}
