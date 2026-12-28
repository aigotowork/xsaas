/** @aiPurpose Verify access feedback never conceals partial failure or invents notice delivery. */
import { describe, expect, test } from "vitest";

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { getTranslator } from "@xsaas/i18n/translator.ts";
import type { BanUserResult, UnbanUserResult } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { selectAccessFeedback } from "./access-feedback";

const BAN_RESULT: BanUserResult = {
  userId: "user-1", email: "user@example.com", bannedAt: new Date(0), alreadyBanned: false,
  revokedApiKeyCount: 2, revokedGrantCount: 1, revokedInvitationCount: 3,
  cancelledSubscriptionCount: 1, subscriptionCancellationFailedCount: 0, noticeOutcome: "queued",
};
const UNBAN_RESULT: UnbanUserResult = {
  userId: "user-1", wasNotBanned: false, cancelledSubscriptionCount: 1, noticeOutcome: "queued",
};

describe("retained access outcomes", () => {
  test("a queued notice does not conceal a failed subscription cancellation", () => {
    expect(selectAccessFeedback({ action: "ban", result: { ...BAN_RESULT, subscriptionCancellationFailedCount: 1 } }))
      .toEqual({ type: "warning", noticeKey: "banQueued" });
  });

  test("a repeated ban reports cleanup without claiming a second notice", () => {
    expect(selectAccessFeedback({ action: "ban", result: { ...BAN_RESULT, alreadyBanned: true, noticeOutcome: "not-requested" } }))
      .toEqual({ type: "success", noticeKey: "accessAlreadyBanned" });
  });

  test("a failed cleanup retry remains a warning on an already banned account", () => {
    expect(selectAccessFeedback({ action: "ban", result: { ...BAN_RESULT, alreadyBanned: true, subscriptionCancellationFailedCount: 2, noticeOutcome: "not-requested" } }))
      .toEqual({ type: "warning", noticeKey: "accessAlreadyBanned" });
  });

  test("an already active account does not imply another notice was sent", () => {
    expect(selectAccessFeedback({ action: "unban", result: { ...UNBAN_RESULT, wasNotBanned: true, noticeOutcome: "not-requested" } }))
      .toEqual({ type: "success", noticeKey: "accessAlreadyUnbanned" });
  });

  test.each([
    ["queued", "success", "banQueued", "unbanQueued"],
    ["queue-failed", "warning", "banQueueFailed", "unbanQueueFailed"],
    ["not-requested", "success", "banSilent", "unbanSilent"],
    ["no-email-address", "success", "accessBanNoAddress", "accessUnbanNoAddress"],
  ] as const)("distinguishes the %s notice outcome for both decisions", (noticeOutcome, type, banKey, unbanKey) => {
    expect(selectAccessFeedback({ action: "ban", result: { ...BAN_RESULT, noticeOutcome } })).toEqual({ type, noticeKey: banKey });
    expect(selectAccessFeedback({ action: "unban", result: { ...UNBAN_RESULT, noticeOutcome } })).toEqual({ type, noticeKey: unbanKey });
  });

  test.each(LOCALES)("%s supplies the moved registration namespace and truthful access results", async (locale) => {
    const catalog = await loadCatalog(locale);
    const users = catalog.Client.Admin.Users;
    const t = await getTranslator({ locale, namespace: "Client.Admin.Users" });
    const blocked = await getTranslator({ locale, namespace: "Client.Admin.BlockedEmails" });
    for (const noticeOutcome of ["queued", "queue-failed", "not-requested", "no-email-address"] as const) {
      const ban = selectAccessFeedback({ action: "ban", result: { ...BAN_RESULT, noticeOutcome } });
      const unban = selectAccessFeedback({ action: "unban", result: { ...UNBAN_RESULT, noticeOutcome } });
      expect(users[ban.noticeKey]).toBeTruthy();
      expect(users[unban.noticeKey]).toBeTruthy();
    }
    expect(t("accessBanCounts", { keys: 2, apps: 3, invitations: 4, subscriptions: 5 })).not.toContain("Client.Admin");
    expect(t("accessCancellationFailed", { count: 2 })).not.toContain("Client.Admin");
    expect(t("accessHistorySubscriptions", { count: 3 })).not.toContain("Client.Admin");
    expect(t("historyNoticeSent")).toBe(users.historyNoticeSent);
    expect(t("historyNoticeNotSent")).toBe(users.historyNoticeNotSent);
    expect(t("accessCancellationPending", { teams: "workspace-1" })).toContain("workspace-1");
    expect(blocked("scopeNotice")).toBe(catalog.Client.Admin.BlockedEmails.scopeNotice);
  });
});
