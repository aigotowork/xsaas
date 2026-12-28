/** @aiPurpose Exercise feedback submission, administration handling and explicit contacts through real pages. */
import { expect, test } from "vitest";

import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { DEFAULT_LOCALE } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";

import { clickAppRole, expectAppRole, expectAppRoleText, expectAppText, fetchAppPath, fillAppLabel, getAppCookie, getAppCurrentUrl, loadAppFrame, navigateAppFrame } from "./app-frame";
import { SEEDED_ADMIN_EMAIL, SEEDED_MEMBER_EMAIL, SEEDED_USER_PASSWORD, signInWithPassword } from "./auth-helpers";
import { scaleE2ETimeout } from "./e2e-environment.mjs";
import { queryLocalD1, sqlStringLiteral } from "./local-wrangler-state";

const messages = await loadCatalog(DEFAULT_LOCALE);
const copy = messages.Client.Feedback;
const adminCopy = messages.Client.Admin.FeedbackInbox;

test("anonymous page submission without email is visible and explicitly handled in the real admin page", async () => {
  const message = `Anonymous feedback ${crypto.randomUUID()}`;
  await loadAppFrame("/feedback", { waitForNetworkIdle: true });
  await fillAppLabel({ label: copy.message, value: message });
  await clickAppRole("button", copy.submit, { exact: true });
  await expectAppText(copy.successTitle, { exact: true });
  const row = await queryLocalD1({ sql: `select id, state, coalesce(userId, ''), coalesce(contactEmail, '') from feedback_submission where message=${sqlStringLiteral(message)};` });
  const [feedbackId, state, userId, email] = row.split("|");
  expect(state).toBe("new");
  expect(userId).toBe("");
  expect(email).toBe("");
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame("/admin/feedback?state=new&source=web_form&page=1&pageSize=10");
  await clickAppRole("link", message, { exact: true });
  await expectAppRole("heading", adminCopy.detail, { exact: true });
  expect(Object.fromEntries(new URL(getAppCurrentUrl()).searchParams)).toEqual({ page: "1", pageSize: "10", state: "new", source: "web_form" });
  await expectAppText(message, { exact: true });
  await expectAppText(adminCopy.contactNoChannels, { exact: true });
  await clickAppRole("button", adminCopy.markHandled, { exact: true });
  await expectAppRole("button", adminCopy.reopen, { exact: true });
  expect(await queryLocalD1({ sql: `select state, revision from feedback_submission where id=${sqlStringLiteral(feedbackId)};` })).toBe("handled|1");
  await clickAppRole("button", adminCopy.reopen, { exact: true });
  await expectAppRole("button", adminCopy.markHandled, { exact: true });
  expect(await queryLocalD1({ sql: `select state, revision from feedback_submission where id=${sqlStringLiteral(feedbackId)};` })).toBe("new|2");
  await clickAppRole("link", adminCopy.back, { exact: true });
  expect(Object.fromEntries(new URL(getAppCurrentUrl()).searchParams)).toEqual({ page: "1", pageSize: "10", state: "new", source: "web_form" });
  await expectAppRole("link", message, { exact: true });
}, scaleE2ETimeout(60_000));

test("signed-in page submission keeps the original account separate from the filled email and contacts that account", async () => {
  const message = `Signed-in feedback ${crypto.randomUUID()}`;
  const contactTitle = `A private contact ${crypto.randomUUID()}`;
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame("/feedback");
  await fillAppLabel({ label: copy.message, value: message });
  await fillAppLabel({ label: copy.email, value: "independent-external@example.com" });
  await clickAppRole("button", copy.submit, { exact: true });
  await expectAppText(copy.successTitle, { exact: true });
  const owner = await queryLocalD1({ sql: `select id from user where email=${sqlStringLiteral(SEEDED_MEMBER_EMAIL)};` });
  const row = await queryLocalD1({ sql: `select id,userId,contactEmail from feedback_submission where message=${sqlStringLiteral(message)};` });
  const [feedbackId, userId, email] = row.split("|");
  expect(userId).toBe(owner);
  expect(email).toBe("independent-external@example.com");
  await signInWithPassword({ email: SEEDED_ADMIN_EMAIL, password: SEEDED_USER_PASSWORD });
  await navigateAppFrame(`/admin/feedback/${feedbackId}`);
  await clickAppRole("radio", adminCopy.notificationChannel, { exact: true });
  await fillAppLabel({ label: adminCopy.subject, value: contactTitle });
  await fillAppLabel({ label: adminCopy.contactText, value: "One explicit notification to the original feedback user." });
  // A target write failure leaves the real durable intent; a later page must recover its original key.
  await queryLocalD1({ sql: `CREATE TRIGGER feedback_e2e_reject_publication BEFORE INSERT ON notification WHEN NEW.feedbackId=${sqlStringLiteral(feedbackId)} BEGIN SELECT RAISE(ABORT, 'fixture unavailable'); END;` });
  let originalContact: string;
  try {
    await clickAppRole("button", adminCopy.contactSend, { exact: true });
    await expectAppRole("button", adminCopy.contactNew, { exact: true });
    await expectAppRoleText({ role: "status", name: "", text: adminCopy.contactUnconfirmed, exact: true });
    originalContact = await queryLocalD1({ sql: `select id,requestKey,createdAt,channel,acceptanceState,coalesce(targetId,'') from feedback_contact where feedbackId=${sqlStringLiteral(feedbackId)};` });
    expect(originalContact.split("|").slice(3)).toEqual(["notification", "unconfirmed", ""]);
  } finally {
    await queryLocalD1({ sql: "DROP TRIGGER IF EXISTS feedback_e2e_reject_publication;" });
  }
  await navigateAppFrame(`/admin/feedback/${feedbackId}`);
  await clickAppRole("button", adminCopy.contactRead, { exact: true });
  await expectAppRole("button", adminCopy.contactRecover, { exact: true });
  await fillAppLabel({ label: adminCopy.subject, value: contactTitle });
  await fillAppLabel({ label: adminCopy.contactText, value: "Completed after recovering the original historical contact key." });
  await clickAppRole("button", adminCopy.contactSend, { exact: true });
  await expectAppText(adminCopy.contactAccepted, { exact: true });
  const recoveredIdentity = await queryLocalD1({ sql: `select id,requestKey,createdAt,channel from feedback_contact where feedbackId=${sqlStringLiteral(feedbackId)};` });
  expect(recoveredIdentity).toBe(originalContact.split("|").slice(0, 4).join("|"));
  const saved = await queryLocalD1({ sql: `select acceptanceState, recipientUserId, coalesce(recipientEmail,''), targetId from feedback_contact where feedbackId=${sqlStringLiteral(feedbackId)};` });
  const [acceptance, recipientId, recipientEmail, targetId] = saved.split("|");
  expect(acceptance).toBe("accepted");
  expect(recipientId).toBe(owner);
  expect(recipientEmail).toBe("");
  expect(targetId).toBeTruthy();
  await clickAppRole("button", adminCopy.contactRecover, { exact: true });
  expect(await queryLocalD1({ sql: `select count(*) from feedback_contact where feedbackId=${sqlStringLiteral(feedbackId)};` })).toBe("1");
  await clickAppRole("button", adminCopy.contactNew, { exact: true });
  await clickAppRole("radio", adminCopy.emailChannel, { exact: true });
  await fillAppLabel({ label: adminCopy.subject, value: `Email ${contactTitle}` });
  await fillAppLabel({ label: adminCopy.contactText, value: "An explicit independent email contact to the filled external address." });
  await clickAppRole("button", adminCopy.contactSend, { exact: true });
  await expectAppRole("button", adminCopy.contactNew, { exact: true });
  await expectAppRoleText({ role: "status", name: "", text: adminCopy.contactAccepted, exact: true });
  const emailContact = await queryLocalD1({ sql: `select c.acceptanceState,c.recipientEmail,coalesce(c.recipientUserId,''),m.recipientAddress,c.targetId from feedback_contact c join email_message m on m.id=c.targetId where c.feedbackId=${sqlStringLiteral(feedbackId)} and c.channel='email';` });
  const [emailAcceptance, fixedEmail, relatedUser, messageRecipient, messageId] = emailContact.split("|");
  expect(emailAcceptance).toBe("accepted");
  expect(fixedEmail).toBe(email);
  expect(relatedUser).toBe("");
  expect(messageRecipient).toBe(email);
  expect(messageId).toBeTruthy();
  expect(messageId).not.toBe(targetId);
  await clickAppRole("button", adminCopy.contactRecover, { exact: true });
  expect(await queryLocalD1({ sql: `select count(*) from feedback_contact where feedbackId=${sqlStringLiteral(feedbackId)};` })).toBe("2");
  expect(await queryLocalD1({ sql: `select state, revision from feedback_submission where id=${sqlStringLiteral(feedbackId)};` })).toBe("new|0");
}, scaleE2ETimeout(60_000));

test("public JSON replays one accepted submission and rejects forged account input", async () => {
  const requestKey = crypto.randomUUID();
  const init: RequestInit = { method: "POST", headers: { "content-type": "application/json", "idempotency-key": requestKey }, body: JSON.stringify({ message: `API feedback ${requestKey}`, locale: DEFAULT_LOCALE }) };
  for (let retry = 0; retry < 2; retry++) {
    const response = await fetchAppPath("/api/feedback", init);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ success: true });
  }
  expect(await queryLocalD1({ sql: `select count(*) from feedback_submission where submissionKey=${sqlStringLiteral(requestKey)};` })).toBe("1");
  const refused = await fetchAppPath("/api/feedback", { ...init, body: JSON.stringify({ message: "forged user", userId: "untrusted-user" }) });
  expect(refused.status).toBe(400);
});

test("anonymous and ordinary signed-in visitors cannot open feedback administration", async () => {
  const anonymous = await fetchAppPath("/admin/feedback", { redirect: "manual" });
  expect([302, 303, 307, 308]).toContain(anonymous.status);
  await signInWithPassword({ email: SEEDED_MEMBER_EMAIL, password: SEEDED_USER_PASSWORD });
  const session = await getAppCookie(SESSION_COOKIE_NAME);
  const member = await fetchAppPath("/admin/feedback", { redirect: "manual", headers: { Cookie: `${SESSION_COOKIE_NAME}=${session}` } });
  expect([302, 303, 307, 308]).toContain(member.status);
});
