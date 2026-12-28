/** @aiPurpose Verify contextual admin contact and the recipient's independent notification read state. */
import { expect, test } from "vitest";
import { parseWranglerConfig } from "@xsaas/tooling/utils/parse-wrangler.mjs";
import { SESSION_COOKIE_NAME } from "../../config/constants";
import { DEFAULT_LOCALE } from "../../config/i18n/config";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import { clickAppRole, expectAppLabelValue, expectAppPathname, expectAppRole, expectAppText, fetchAppPath, fillAppLabel, getAppCookie, getAppCurrentUrl, navigateAppFrame } from "./app-frame";
import { createVerifiedUserInLocalD1, DEFAULT_MESSAGES, SEEDED_ADMIN_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";
import { uniqueSuffix } from "./team-helpers";

const COPY = DEFAULT_MESSAGES.Client.Notifications;
const USER_COPY = DEFAULT_MESSAGES.Client.Admin.Users;
const MAIL_COPY = DEFAULT_MESSAGES.Client.Admin.MailOutbound;
const MAIL_OPERATIONS_COPY = DEFAULT_MESSAGES.Client.Admin.MailOperations;
const translate = await getTranslator({ locale: DEFAULT_LOCALE, namespace: "Client.Notifications" });
const configuredMailbox: unknown = parseWranglerConfig().vars?.EMAIL_REPLY_TO;

test("contacts the selected account and delivers a notification only to its personal inbox", async () => {
  const suffix = uniqueSuffix();
  const email = `notification-recipient-${suffix}@example.com`;
  const otherEmail = `notification-other-${suffix}@example.com`;
  const title = `Account update ${suffix}`;
  const body = `Your account update is ready. Reference ${suffix}.`;
  await createVerifiedUserInLocalD1({ email });
  await createVerifiedUserInLocalD1({ email: otherEmail });
  const userId = await queryLocalD1({ sql: `select id from user where email = ${sqlStringLiteral(email)};` });
  expect(userId).not.toBe("");

  const detailPath = `/admin/users/${encodeURIComponent(userId)}`;
  await signInWithPassword({
    email: SEEDED_ADMIN_EMAIL,
    password: SEEDED_USER_PASSWORD,
    redirectPath: detailPath,
  });
  await clickAppRole("link", USER_COPY.sendEmail, { exact: true });
  await expectAppPathname("/admin/mail/compose");
  expect(new URL(getAppCurrentUrl()).searchParams.get("userId")).toBe(userId);
  await expectAppText(`${MAIL_COPY.userId}: ${userId}`, { exact: true });
  await fillAppLabel({ label: MAIL_COPY.subject, value: title });

  await navigateAppFrame(detailPath);
  await clickAppRole("link", USER_COPY.sendNotification, { exact: true });
  await expectAppPathname("/admin/notifications");
  expect(new URL(getAppCurrentUrl()).searchParams.get("userId")).toBe(userId);
  await expectAppLabelValue({ label: COPY.userId, value: userId });
  await fillAppLabel({ label: COPY.notificationTitle, value: title });
  await fillAppLabel({ label: COPY.body, value: body });
  await clickAppRole("button", COPY.preview, { exact: true });
  await clickAppRole("button", COPY.publish, { exact: true });
  await expectAppText(translate("published", { count: 1 }), { exact: true });
  await clickAppRole("link", COPY.inspect, { exact: true });
  await expectAppRole("heading", COPY.inspect, { exact: true });
  expect(new URL(getAppCurrentUrl()).searchParams.get("userId")).toBe(userId);
  await clickAppRole("link", COPY.back, { exact: true });
  await expectAppPathname("/admin/notifications");
  expect(new URL(getAppCurrentUrl()).searchParams.get("userId")).toBe(userId);
  await expectAppLabelValue({ label: COPY.userId, value: userId });

  const notificationId = await queryLocalD1({
    sql: `select n.id from notification n join notification_receipt r on r.notificationId = n.id
      where r.userId = ${sqlStringLiteral(userId)}
      and json_extract(n.content, '$.variants[0].title') = ${sqlStringLiteral(title)};`,
  });
  expect(notificationId).not.toBe("");
  expect(await queryLocalD1({
    sql: `select count(*) from notification_receipt where notificationId = ${sqlStringLiteral(notificationId)};`,
  })).toBe("1");

  await signInWithPassword({ email, password: SEEDED_USER_PASSWORD, redirectPath: "/notifications" });
  await expectAppText(title, { exact: true });
  await expectAppText(body, { exact: true });
  await expectAppText(translate("unreadCount", { count: 1 }), { exact: true });
  await clickAppRole("button", COPY.markRead, { exact: true });
  await expectAppText(translate("unreadCount", { count: 0 }), { exact: true });
  const readAtSql = `select readAt from notification_receipt
    where notificationId = ${sqlStringLiteral(notificationId)} and userId = ${sqlStringLiteral(userId)};`;
  const firstReadAt = await queryLocalD1({ sql: readAtSql });
  expect(Number(firstReadAt)).toBeGreaterThan(0);
  await navigateAppFrame("/notifications?unread=true");
  await expectAppText(COPY.emptyUnread, { exact: true });
  await navigateAppFrame("/notifications");
  await expectAppText(title, { exact: true });
  await expectAppText(COPY.read, { exact: true });
  expect(await queryLocalD1({ sql: readAtSql })).toBe(firstReadAt);

  await signInWithPassword({ email: otherEmail, password: SEEDED_USER_PASSWORD, redirectPath: "/notifications" });
  await expectAppRole("heading", COPY.title, { exact: true });
  await expectAppText(COPY.emptyDescription, { exact: true });
}, scaleE2ETimeout(60_000));

test.skipIf(typeof configuredMailbox !== "string" || configuredMailbox.length === 0)("receives a local support email and replies from the private admin mailbox", async () => {
  const mailbox = String(configuredMailbox);
  const suffix = uniqueSuffix();
  const sender = `support-visitor-${suffix}@example.net`;
  const subject = `Support request ${suffix}`;
  const text = `Please help with account access. Reference ${suffix}.`;
  const reply = `We received your request. Reference ${suffix}.`;
  const filename = `evidence-${suffix}.txt`;
  const attachment = `Private support evidence ${suffix}`;
  const boundary = `support-${suffix}`;
  const raw = [
    `From: ${sender}`,
    `Reply-To: ${sender}`,
    `To: ${mailbox}`,
    `Subject: ${subject}`,
    `Message-ID: <support-${suffix}@example.net>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/mixed; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "",
    text,
    `--${boundary}`,
    "Content-Type: text/plain",
    `Content-Disposition: attachment; filename="${filename}"`,
    "Content-Transfer-Encoding: base64",
    "",
    Buffer.from(attachment).toString("base64"),
    `--${boundary}--`,
    "",
  ].join("\r\n");
  const response = await fetchAppPath(`/cdn-cgi/local/email?${new URLSearchParams({ from: sender, to: mailbox })}`, {
    method: "POST", headers: { "Content-Type": "message/rfc822" }, body: raw,
  });
  expect(response.status).toBe(200);
  await expect.poll(() => queryLocalD1({
    sql: `select bodyState from email_message where envelopeFrom = ${sqlStringLiteral(sender)};`,
  }), { timeout: scaleE2ETimeout(20_000), interval: 100 }).toBe("ready");
  const stored = await queryLocalD1({
    sql: `select conversationId, id, coalesce(matchedUserId, '') from email_message where envelopeFrom = ${sqlStringLiteral(sender)};`,
  });
  const [conversationId, messageId, matchedUserId] = stored.split("|");
  expect(matchedUserId).toBe("");

  await signInWithPassword({
    email: SEEDED_ADMIN_EMAIL,
    password: SEEDED_USER_PASSWORD,
    redirectPath: "/admin/mail?attention=1",
    expectedPathname: "/admin/mail",
  });
  expect(new URL(getAppCurrentUrl()).searchParams.get("attention")).toBe("1");
  await clickAppRole("link", subject, { exact: true });
  await expectAppPathname(`/admin/mail/${conversationId}`);
  expect(new URL(getAppCurrentUrl()).searchParams.get("returnTo")).toBe("/admin/mail?attention=1");
  await expectAppText(text, { exact: true });
  await expectAppRole("link", filename, { exact: true });
  const contentPath = `/admin/mail/${conversationId}/content/${messageId}`;
  const unauthorized = await fetchAppPath(contentPath);
  expect(unauthorized.status).toBe(403);
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  expect(session).toBeTruthy();
  const headers = { Cookie: `${SESSION_COOKIE_NAME}=${session}` };
  const original = await fetchAppPath(contentPath, { headers });
  expect(original.status).toBe(200);
  expect(original.headers.get("cache-control")).toContain("no-store");
  expect(await original.text()).toBe(raw);
  const attachmentId = await queryLocalD1({ sql: `select id from email_attachment where messageId = ${sqlStringLiteral(messageId)};` });
  const download = await fetchAppPath(`${contentPath}?attachment=${encodeURIComponent(attachmentId)}`, { headers });
  expect(download.status).toBe(200);
  expect(download.headers.get("content-disposition")).toContain("attachment;");
  expect(await download.text()).toBe(attachment);

  await clickAppRole("link", MAIL_COPY.compose, { exact: true });
  await expectAppPathname("/admin/mail/compose");
  expect(new URL(getAppCurrentUrl()).searchParams.get("inboundMessageId")).toBe(messageId);
  expect(new URL(getAppCurrentUrl()).searchParams.get("returnTo")).toContain(`/admin/mail/${conversationId}?`);
  await fillAppLabel({ label: MAIL_COPY.text, value: reply });
  await clickAppRole("link", MAIL_COPY.back, { exact: true });
  await expectAppPathname(`/admin/mail/${conversationId}`);
  await clickAppRole("link", MAIL_COPY.compose, { exact: true });
  await expectAppLabelValue({ label: MAIL_COPY.text, value: reply });
  await clickAppRole("button", MAIL_COPY.send, { exact: true });
  await expectAppText(MAIL_COPY.accepted, { exact: true });
  expect(await queryLocalD1({
    sql: `select submission, recipientAddress, inReplyTo from email_message
      where conversationId = ${sqlStringLiteral(conversationId)} and direction = 'outbound';`,
  })).toBe(`simulated|${sender}|<support-${suffix}@example.net>`);
  await navigateAppFrame(`/admin/mail/${conversationId}`);
  await expectAppText(reply, { exact: true });
  await navigateAppFrame("/admin/mail/operations");
  await expectAppRole("heading", MAIL_OPERATIONS_COPY.title, { exact: true });
  await expectAppText(MAIL_OPERATIONS_COPY["local-simulation"], { exact: true });
  await expectAppText(MAIL_OPERATIONS_COPY.remoteNotice, { exact: true });
  await expectAppRole("link", MAIL_OPERATIONS_COPY.provider, { exact: true });
}, scaleE2ETimeout(60_000));
