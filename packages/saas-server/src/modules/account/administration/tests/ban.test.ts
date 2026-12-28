/** @aiPurpose Verify native ban sequencing, repair and original notice identity without global service mocks. */
import { beforeEach, expect, test, vi } from "vitest";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { createAccountBanAdministration } from "../ban";
vi.mock("server-only", () => ({}));
const instant = new Date("2026-11-02T12:00:00Z");
const originalEvent = { id: "original-ban-event", createdAt: new Date("2026-11-02T11:59:58Z") };
const order: string[] = [];
const repo = {
  findUser: vi.fn(), readOwnedAndMemberTeams: vi.fn(), listApiKeyIds: vi.fn(), listPendingInvitations: vi.fn(),
  revokeSentInvitations: vi.fn(), readSubscriptionId: vi.fn(), finalizeEvent: vi.fn(), readBanStamp: vi.fn(),
  flipBan: vi.fn(), liftBan: vi.fn(), appendEvent: vi.fn(), readLatestCancellationCount: vi.fn(), listUserBanEvents: vi.fn(),
};
const keys = { deleteApiKeysByIds: vi.fn() };
const oauth = { listConnectedAppsForUser: vi.fn(), revokeAllOAuthGrantsForUser: vi.fn() };
const billing = { getTeamBillingRisk: vi.fn(), cancelTeamSubscriptionAsAdmin: vi.fn(), enqueueBillingCancelSubscription: vi.fn() };
const sessions = { deleteAll: vi.fn(), refresh: vi.fn(), purgePrincipalCaches: vi.fn() };
const mailer = { sendBanNoticeEmail: vi.fn(), sendUnbanNoticeEmail: vi.fn() };
const bans = createAccountBanAdministration({ repo, keys, oauth, billing, sessions, mailer, now: () => instant });
const command = { userId: "owner", internalReason: "private staff reason", externalReason: "Visible reason", sendEmail: true, actorUserId: "staff" };
beforeEach(() => {
  vi.resetAllMocks(); order.length = 0;
  repo.findUser.mockResolvedValue({ id: "owner", email: "owner@example.test", firstName: "Ada", role: ROLES_ENUM.USER, bannedAt: null });
  repo.flipBan.mockImplementation(async () => { order.push("write"); return true; });
  repo.appendEvent.mockResolvedValue(originalEvent);
  repo.finalizeEvent.mockResolvedValue(undefined);
  sessions.refresh.mockResolvedValue(undefined);
  repo.listApiKeyIds.mockResolvedValue([{ id: "key" }]);
  repo.readOwnedAndMemberTeams.mockResolvedValue({ ownedTeamIds: [], memberOnlyTeams: [] });
  keys.deleteApiKeysByIds.mockImplementation(async () => { order.push("keys"); return 1; });
  oauth.revokeAllOAuthGrantsForUser.mockImplementation(async () => { order.push("oauth"); return 1; });
  repo.revokeSentInvitations.mockResolvedValue(0);
  sessions.deleteAll.mockImplementation(async () => { order.push("sessions"); });
  sessions.purgePrincipalCaches.mockImplementation(async () => { order.push("purge"); });
  mailer.sendBanNoticeEmail.mockImplementation(async () => { order.push("notice"); });
});
test("commits the ban before independent cleanup, sessions, purge and notice", async () => {
  const result = await bans.banUser(command);
  expect(result).toMatchObject({ bannedAt: instant, alreadyBanned: false, noticeOutcome: "queued" });
  expect(order[0]).toBe("write");
  expect(order.indexOf("keys")).toBeLessThan(order.indexOf("sessions"));
  expect(order.indexOf("oauth")).toBeLessThan(order.indexOf("sessions"));
  expect(order.indexOf("sessions")).toBeLessThan(order.indexOf("purge"));
  expect(order.indexOf("purge")).toBeLessThan(order.indexOf("notice"));
  const notice = mailer.sendBanNoticeEmail.mock.calls[0][0];
  expect(notice.operation).toEqual({ source: { kind: "user-ban", id: command.userId }, requestKey: originalEvent.id, requestedAt: originalEvent.createdAt.toISOString() });
  expect(JSON.stringify(notice)).not.toContain(command.internalReason);
});
test("repeat ban repairs cleanup but emits no second event or notice", async () => {
  repo.flipBan.mockResolvedValue(false);
  repo.readBanStamp.mockResolvedValue(originalEvent.createdAt);
  const result = await bans.banUser(command);
  expect(result).toMatchObject({ alreadyBanned: true, bannedAt: originalEvent.createdAt, revokedApiKeyCount: 1 });
  expect(repo.appendEvent).not.toHaveBeenCalled();
  expect(mailer.sendBanNoticeEmail).not.toHaveBeenCalled();
  expect(sessions.purgePrincipalCaches).toHaveBeenCalled();
});
test("one failed revocation cannot skip other stores or cache purge", async () => {
  keys.deleteApiKeysByIds.mockRejectedValue(new Error("D1 unavailable"));
  await expect(bans.banUser(command)).resolves.toMatchObject({ revokedApiKeyCount: 0, revokedGrantCount: 1 });
  expect(repo.revokeSentInvitations).toHaveBeenCalled();
  expect(sessions.deleteAll).toHaveBeenCalled();
  expect(sessions.purgePrincipalCaches).toHaveBeenCalled();
});
test("queue failure cannot stamp noticeQueuedAt or undo a committed ban", async () => {
  mailer.sendBanNoticeEmail.mockRejectedValue(new Error("Queue unavailable"));
  await expect(bans.banUser(command)).resolves.toMatchObject({ noticeOutcome: "queue-failed" });
  expect(repo.finalizeEvent).not.toHaveBeenCalled();
});
test("admin and self-ban refusal precede any write", async () => {
  repo.findUser.mockResolvedValue({ role: ROLES_ENUM.ADMIN });
  await expect(bans.banUser(command)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  repo.findUser.mockResolvedValue({ role: ROLES_ENUM.USER });
  await expect(bans.banUser({ ...command, actorUserId: command.userId })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
  expect(repo.flipBan).not.toHaveBeenCalled();
});
test("unban keeps the prior cancellation count and original event operation", async () => {
  repo.findUser.mockResolvedValue({ id: "owner", email: "owner@example.test", firstName: "Ada", role: ROLES_ENUM.USER, bannedAt: instant });
  repo.readLatestCancellationCount.mockResolvedValue(2);
  repo.liftBan.mockResolvedValue(true);
  sessions.refresh.mockResolvedValue(undefined);
  mailer.sendUnbanNoticeEmail.mockResolvedValue(undefined);
  await expect(bans.unbanUser(command)).resolves.toMatchObject({ wasNotBanned: false, cancelledSubscriptionCount: 2, noticeOutcome: "queued" });
  expect(mailer.sendUnbanNoticeEmail).toHaveBeenCalledWith(expect.objectContaining({
    operation: { source: { kind: "user-unban", id: command.userId }, requestKey: originalEvent.id, requestedAt: originalEvent.createdAt.toISOString() },
    cancelledSubscriptionCount: 2,
  }));
  expect(keys.deleteApiKeysByIds).not.toHaveBeenCalled();
});
test("a concurrent unban loser appends no event and accepts no notice", async () => {
  repo.findUser.mockResolvedValue({ id: "owner", role: ROLES_ENUM.USER, bannedAt: instant });
  repo.readLatestCancellationCount.mockResolvedValue(2);
  repo.liftBan.mockResolvedValue(false);
  await expect(bans.unbanUser(command)).resolves.toMatchObject({ wasNotBanned: true, noticeOutcome: "not-requested" });
  expect(repo.appendEvent).not.toHaveBeenCalled();
  expect(mailer.sendUnbanNoticeEmail).not.toHaveBeenCalled();
  expect(sessions.refresh).not.toHaveBeenCalled();
});
