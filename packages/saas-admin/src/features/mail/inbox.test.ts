/** @aiPurpose Verify authorized inbox composition, return scopes and safe support message presentation. */
import { beforeEach, expect, test, vi } from "vitest";
import { createElement } from "react";
import { adminScreenInput } from "../../testing/screen-input.fixture";
import { renderAdmin } from "../../testing/render-admin.fixture";
import type { EmailMessageView } from "@xsaas/saas-server/modules/email/index.ts";

const ports = vi.hoisted(() => ({ list: vi.fn(), conversation: vi.fn() }));
vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: { adminListMail: ports.list, adminGetMailConversation: ports.conversation } }));
const { loadScreen: InboxPage } = await import("./screen");
const { MailMessage } = await import("./[conversationId]/mail-message");
const { loadScreen: ConversationPage } = await import("./[conversationId]/screen");

beforeEach(() => {
  ports.list.mockReset().mockResolvedValue({ items: [], nextCursor: null });
  ports.conversation.mockReset().mockResolvedValue({ items: [], nextCursor: null });
});

test("inbox denies before reading mail and renders its empty state and linked routes", async () => {
  ports.list.mockRejectedValueOnce(new Error("forbidden"));
  await expect(InboxPage(adminScreenInput())).rejects.toThrow("forbidden");
  expect(ports.list).toHaveBeenCalledOnce();
  const markup = await renderAdmin({ children: await InboxPage(adminScreenInput()) });
  expect(markup).toContain('href="/admin/mail/compose?returnTo=%2Fadmin%2Fmail"');
  expect(markup).toContain('href="/admin/mail/sent"');
  expect(markup).toContain('href="/admin/mail/operations?returnTo=%2Fadmin%2Fmail"');
  expect(markup.match(/<h1\b/g)).toHaveLength(1);
  expect(markup).not.toContain("<main");
});

test("message HTML is escaped and all downloadable content uses a local authorized route", async () => {
  const markup = await renderAdmin({ children: createElement(MailMessage, { message: fixture({ text: "<script>alert(1)</script>" }) }) });
  expect(markup).toContain("&lt;script&gt;");
  expect(markup).not.toContain("<script>");
  expect(markup).toContain('href="/admin/mail/econ_fixture/content/emsg_fixture"');
  expect(markup).toContain("download=");
  expect(markup).toContain("inboundMessageId=emsg_fixture");
  expect(markup).not.toContain("mail/inbound/");
});

test("Ant Design inbox rows open their actual conversation and preserve untrusted subjects as text", async () => {
  ports.list.mockResolvedValue({ items: [{
    conversationId: "econ_fixture", latestMessageId: "emsg_fixture", subject: "<script>subject</script>",
    externalAddress: "visitor@example.net", lastActivityAt: "2026-11-01T00:00:00.000Z", needsAttention: true,
  }], nextCursor: null });
  const markup = await renderAdmin({ children: await InboxPage(adminScreenInput()) });
  expect(markup).toContain('href="/admin/mail/econ_fixture?returnTo=%2Fadmin%2Fmail"');
  expect(markup).toContain("&lt;script&gt;subject&lt;/script&gt;");
  expect(markup).not.toContain("<script>");
});

test("attention and cursor survive opening a conversation and its return and next links", async () => {
  const returnTo = "/admin/mail?cursor=inbox-cursor&attention=1";
  ports.list.mockResolvedValue({ items: [{ conversationId: "econ_fixture", subject: "Original", externalAddress: null, lastActivityAt: "2026-11-01T00:00:00.000Z" }], nextCursor: "next-inbox" });
  const inbox = await renderAdmin({ children: await InboxPage(adminScreenInput({ searchParams: { cursor: "inbox-cursor", attention: "1" } })) });
  expect(ports.list).toHaveBeenCalledWith({ query: { cursor: "inbox-cursor", attentionOnly: "true", limit: "25" } }, { signal: expect.any(AbortSignal) });
  expect(inbox).toContain(`returnTo=${encodeURIComponent(returnTo)}`);
  expect(inbox).toContain("cursor=next-inbox&amp;attention=1");
  ports.conversation.mockResolvedValue({ items: [], nextCursor: "next-message" });
  const conversation = await renderAdmin({ children: await ConversationPage(adminScreenInput({ params: { locale: adminScreenInput().locale, conversationId: "econ_fixture" }, searchParams: { cursor: "message-cursor", returnTo } })) });
  expect(ports.conversation).toHaveBeenCalledWith({ params: { conversationId: "econ_fixture" }, query: { cursor: "message-cursor", limit: "25" } }, { signal: expect.any(AbortSignal) });
  expect(conversation).toContain('href="/admin/mail?cursor=inbox-cursor&amp;attention=1"');
  expect(conversation).toContain(`cursor=next-message&amp;returnTo=${encodeURIComponent(returnTo)}`);
});

test.each(["pending", "parse-failed", "ready", "expired", "purging"] as const)("state %s has feedback and permits replies only when ready", async (bodyState) => {
  const markup = await renderAdmin({ children: createElement(MailMessage, { message: fixture({ bodyState, text: null }) }) });
  expect(markup).toContain('role="alert"');
  expect(markup.includes("inboundMessageId=emsg_fixture")).toBe(bodyState === "ready");
  expect(markup.includes('href="/admin/mail/econ_fixture/content/emsg_fixture"')).toBe(bodyState !== "expired" && bodyState !== "purging");
});

function fixture(input: Partial<EmailMessageView>): EmailMessageView {
  return {
    messageId: "emsg_fixture", conversationId: "econ_fixture", direction: "inbound", receivedAt: null, subject: null,
    envelopeFrom: "visitor@example.net", envelopeTo: "support@example.org", headerFrom: "visitor@example.net",
    replyAddress: "visitor@example.net", recipientAddress: null, matchedUserId: null, source: null,
    bodyState: "ready", text: "body", attachments: [], receipt: null, ...input,
  };
}
