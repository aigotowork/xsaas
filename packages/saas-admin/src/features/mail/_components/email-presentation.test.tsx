/** @aiPurpose Verify localized RHF mail controls and retained activity investigation scopes during SSR. */
import { expect, test, vi } from "vitest";
import { DEFAULT_LOCALE, LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import type { EmailDiagnosticView, EmailMessageView, EmailReceipt } from "@xsaas/saas-server/modules/email/index.ts";
import { EMAIL_PROVIDER_CONSOLE_URL } from "@xsaas/saas-server/modules/email/constants.ts";
import { EmailComposer } from "./email-composer";
import { EmailWorkForm } from "../operations/email-work-form";
import { SentEmailRecords } from "../sent/records";
import { MailMessage } from "../[conversationId]/mail-message";
import { renderAdmin } from "../../../testing/render-admin.fixture";

vi.mock("server-only", () => ({}));
vi.mock("@xsaas/app/generated/browser/mail-compose.ts", () => ({
  sendEmailAction: () => { throw new Error("Unexpected send during SSR"); },
}));
vi.mock("@xsaas/app/generated/browser/mail-admin.ts", () => ({
  adminFindMailRequestAction: () => { throw new Error("Unexpected recovery during SSR"); },
  adminRetryMailWorkAction: () => { throw new Error("Unexpected retry during SSR"); },
  adminDeleteMailContentAction: () => { throw new Error("Unexpected deletion during SSR"); },
}));

const diagnostics: EmailDiagnosticView = {
  mode: "local-simulation", localChecks: [{ key: "email-binding", state: "present" }],
  remoteChecks: [{ key: "sending-domain", state: "unverified", checkedAt: null }],
  failures: { parse: 1, notAccepted: 2, unknown: 3 }, providerConsoleUrl: EMAIL_PROVIDER_CONSOLE_URL,
};
const receipt: EmailReceipt = {
  messageId: "original-message", conversationId: "original-conversation", acceptedAt: "2026-11-01T00:00:00.000Z",
  submission: "unknown", delivery: "unobserved", queue: "dispatched", providerMessageId: null, failureCode: null,
};

test.each(LOCALES)("mail controls keep unique accessible labels, bound input and truthful diagnostic states in %s", async (locale) => {
  const messages = await loadCatalog(locale);
  const copy = messages.Client.Admin;
  const collectionHref = "/admin/mail/sent?type=support-contact&submission=unknown&cursor=original-cursor&createdAfter=2026-10-01T00%3A00%3A00Z&createdBefore=2026-11-01T00%3A00%3A00Z";
  const html = await renderAdmin({ locale, children: <>
    <EmailComposer actorUserId="staff" address="visitor@example.net" subject="<script>subject</script>" />
    <EmailComposer actorUserId="staff" inboundMessageId="inbound-reply" />
    <EmailWorkForm messageId="original-message" diagnostics={diagnostics} />
    <SentEmailRecords collectionHref={collectionHref} items={[{ type: "support-contact", createdAt: receipt.acceptedAt, maskedRecipient: "v***@example.net", receipt }]} />
  </> });
  const labelIds = Array.from(html.matchAll(/<label[^>]*for="([^"]+)"/g), (match) => match[1]);
  expect(new Set(labelIds).size).toBe(labelIds.length);
  expect(labelIds.filter((id) => id.endsWith("-mail-text"))).toHaveLength(2);
  for (const id of labelIds) {
    expect(html.split(` id="${id}"`)).toHaveLength(2);
  }
  for (const label of [copy.MailOutbound.recipient, copy.MailOutbound.subject, copy.MailOutbound.text, copy.MailOperations.messageId]) {
    expect(html).toContain(label);
  }
  expect(html.match(/<form\b/g)).toHaveLength(3);
  expect(html.match(/method="post"/g)).toHaveLength(3);
  expect(html).toContain('value="visitor@example.net"');
  expect(html).toContain('value="&lt;script&gt;subject&lt;/script&gt;"');
  expect(html).not.toContain("<script>subject</script>");
  expect(html).toContain(copy.MailOperations.remoteNotice);
  expect(html).toContain(copy.MailOperations.unverified);
  expect(html).toContain(copy.MailOutbound.values.unknown);
  expect(html).toContain(`returnTo=${encodeURIComponent(`${collectionHref}&messageId=original-message`)}`);
  expect(html).toContain("cursor=original-cursor&amp;createdAfter=");
}, 20_000);

test.each([
  { bodyState: "pending", raw: true, reply: false },
  { bodyState: "ready", raw: true, reply: true },
  { bodyState: "parse-failed", raw: true, reply: false },
  { bodyState: "purging", raw: false, reply: false },
  { bodyState: "expired", raw: false, reply: false },
] as const)("mail $bodyState retains its exact download and reply eligibility", async ({ bodyState, raw, reply }) => {
  const html = await renderAdmin({ children: <MailMessage message={mailMessage({ bodyState })} /> });
  const rawHref = localizedPathname({ pathname: "/admin/mail/conversation/content/message", locale: DEFAULT_LOCALE });
  expect(html.includes(`href="${rawHref}"`)).toBe(raw);
  expect(html.includes("/admin/mail/compose?")).toBe(reply);
});

test("private mail escapes body and attachment names while retaining transport facts and reply context", async () => {
  const message = mailMessage({ bodyState: "ready" });
  message.attachments = [{ id: "part/id", filename: "<private>.txt", bytes: 42, contentType: "text/plain", disposition: "attachment", contentId: null }];
  message.receipt = receipt;
  const returnTo = "/admin/mail?cursor=original&needsAttention=true";
  const html = await renderAdmin({ children: <MailMessage message={message} returnTo={returnTo} /> });
  const replyHref = localizedPathname({ pathname: `/admin/mail/compose?${new URLSearchParams({ inboundMessageId: message.messageId, returnTo })}`, locale: DEFAULT_LOCALE });
  expect(html).toContain("&lt;script&gt;private body&lt;/script&gt;");
  expect(html).not.toContain("<script>private body</script>");
  expect(html).toContain("&lt;private&gt;.txt");
  expect(html).toContain("?attachment=part%2Fid");
  expect(html).toContain(replyHref.replaceAll("&", "&amp;"));
  const messages = await loadCatalog(DEFAULT_LOCALE);
  expect(html).toContain(messages.Client.Admin.MailOutbound.values.unknown);
  expect(html).toContain(messages.Client.Admin.MailInbox.differentReply);
});

function mailMessage({ bodyState }: { bodyState: EmailMessageView["bodyState"] }): EmailMessageView {
  return {
    messageId: "message", conversationId: "conversation", direction: "inbound", receivedAt: null,
    subject: "<private subject>", envelopeFrom: "sender@example.net", envelopeTo: "support@example.net",
    headerFrom: "sender@example.net", replyAddress: "reply@example.net", recipientAddress: null,
    matchedUserId: null, source: null, bodyState, text: "<script>private body</script>", attachments: [], receipt: null,
  };
}
