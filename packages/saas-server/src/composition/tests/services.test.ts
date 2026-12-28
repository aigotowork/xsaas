/** @aiPurpose Verify independent application service scopes with native authorization, reads and mutations. */
import { expect, test, vi } from "vitest";
import { createSaasServices, type SaasServiceProviders } from "../services";
import { createNotificationService, type NotificationAccess } from "@xsaas/saas-server/modules/notifications/index.ts";
import type { NotificationRepo } from "@xsaas/saas-server/modules/notifications/repository/index.ts";

vi.mock("server-only", () => ({}));

test("construction acquires no service, identity or store until that named capability is used", async () => {
  const app = application({ unread: 2 });
  const services = createSaasServices(app.providers);
  for (const provider of Object.values(app.providers)) {
    expect(provider).not.toHaveBeenCalled();
  }
  expect(await services.notifications.inbox.countUnread()).toBe(2);
  expect(services.notifications).toBe(services.notifications);
  expect(app.providers.notifications).toHaveBeenCalledTimes(1);
  expect(app.providers.account).not.toHaveBeenCalled();
  expect(app.providers.billing).not.toHaveBeenCalled();
  expect(app.providers.teams).not.toHaveBeenCalled();
});

test("two applications never reuse the first application's store or actor", async () => {
  const first = application({ unread: 2 });
  const second = application({ unread: 7 });
  first.access.requirePersonalUser.mockResolvedValue("first-user");
  second.access.requirePersonalUser.mockResolvedValue("second-user");
  const firstServices = createSaasServices(first.providers);
  const secondServices = createSaasServices(second.providers);
  expect(await Promise.all([firstServices.notifications.inbox.countUnread(), secondServices.notifications.inbox.countUnread()]))
    .toEqual([2, 7]);
  await firstServices.notifications.inbox.markRead({ notificationId: "notification" });
  expect(await secondServices.notifications.inbox.countUnread()).toBe(7);
  expect(await firstServices.notifications.inbox.countUnread()).toBe(1);
  expect(first.repo.countUnread.mock.calls.every(([input]) => input.userId === "first-user")).toBe(true);
  expect(second.repo.countUnread.mock.calls.every(([input]) => input.userId === "second-user")).toBe(true);
});

test("a scope reuses a service without memoizing its mutations or current authorization", async () => {
  const app = application({ unread: 3 });
  const services = createSaasServices(app.providers);
  await services.notifications.inbox.markRead({ notificationId: "first-notification" });
  await services.notifications.inbox.markRead({ notificationId: "second-notification" });
  expect(app.repo.markRead).toHaveBeenCalledTimes(2);
  expect(await services.notifications.inbox.countUnread()).toBe(1);
  app.access.requirePersonalUser.mockRejectedValueOnce(new Error("account suspended"));
  await expect(services.notifications.inbox.countUnread()).rejects.toThrow("account suspended");
  expect(app.repo.countUnread).toHaveBeenCalledTimes(1);
  expect(app.providers.notifications).toHaveBeenCalledTimes(1);
});

test("separate requests create distinct native instances even when their application providers match", () => {
  const app = application({ unread: 1 });
  const first = createSaasServices(app.providers);
  const second = createSaasServices(app.providers);
  expect(first.notifications).not.toBe(second.notifications);
  expect(app.providers.notifications).toHaveBeenCalledTimes(2);
});

function application({ unread: initialUnread }: { unread: number }) {
  let unread = initialUnread;
  const now = () => new Date("2026-11-01T00:00:00Z");
  const access = { requireAdmin: vi.fn<NotificationAccess["requireAdmin"]>(async () => "admin"),
    requirePersonalUser: vi.fn<NotificationAccess["requirePersonalUser"]>(async () => "user") };
  const repo = {
    findByRequest: vi.fn<NotificationRepo["findByRequest"]>(async () => null),
    publishAtomically: vi.fn<NotificationRepo["publishAtomically"]>(async () => ({ status: "committed" })),
    countRecipients: vi.fn<NotificationRepo["countRecipients"]>(async () => 0),
    listPublications: vi.fn<NotificationRepo["listPublications"]>(async () => []),
    inspectPublication: vi.fn<NotificationRepo["inspectPublication"]>(async () => null),
    listInbox: vi.fn<NotificationRepo["listInbox"]>(async () => []),
    countUnread: vi.fn<NotificationRepo["countUnread"]>(async () => unread),
    markRead: vi.fn<NotificationRepo["markRead"]>(async () => {
      unread -= 1;
      return { readAt: now().toISOString() };
    }),
    cleanupExpired: vi.fn<NotificationRepo["cleanupExpired"]>(async () => ({ receiptsDeleted: 0, notificationsDeleted: 0 })),
  } satisfies NotificationRepo;
  const providers = {
    account: vi.fn<SaasServiceProviders["account"]>(() => { throw new Error("unused account provider"); }),
    teams: vi.fn<SaasServiceProviders["teams"]>(() => { throw new Error("unused teams provider"); }),
    billing: vi.fn<SaasServiceProviders["billing"]>(() => { throw new Error("unused billing provider"); }),
    notifications: vi.fn(() => createNotificationService({ repo, access, now })),
  } satisfies SaasServiceProviders;
  return { providers, access, repo };
}
