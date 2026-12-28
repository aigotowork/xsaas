/** @aiPurpose Exercise notification policy with isolated repos and clocks, without Cloudflare or session mocks. */
import { describe, expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import type { AdminNotification, NotificationAccess, NotificationCommand } from "../index";
import { createNotificationService } from "../service";
import { NOTIFICATION_MAX_LIFETIME_MS } from "../policy/index";
import type { NotificationRepo, NotificationPublishResult } from "@xsaas/saas-server/modules/notifications/repository/index.ts";

vi.mock("server-only", () => ({}));

const INITIAL_TIME = "2026-11-02T00:00:00.000Z";

describe("notification capability composition", () => {
  test("independent instances use their supplied identities, clocks and repos", async () => {
    const first = fixture({ actorId: "first-admin", instant: INITIAL_TIME });
    const secondTime = "2026-11-03T00:00:00.000Z";
    const second = fixture({ actorId: "second-admin", instant: secondTime });
    expect(first.repo.findByRequest).not.toHaveBeenCalled();
    expect(second.repo.findByRequest).not.toHaveBeenCalled();

    const firstResult = await first.service.admin.send(command(INITIAL_TIME));
    expect(await second.service.admin.findByRequest({ requestKey: "original-event" })).toBeNull();
    const secondResult = await second.service.admin.send(command(secondTime));
    expect(firstResult.publishedAt).toBe(INITIAL_TIME);
    expect(secondResult.publishedAt).toBe(secondTime);
    expect(await first.service.admin.inspect({ notificationId: firstResult.notificationId })).toMatchObject({ actorUserId: "first-admin" });
    expect(await second.service.admin.inspect({ notificationId: secondResult.notificationId })).toMatchObject({ actorUserId: "second-admin" });
  });

  test("a retained original request replays after its initial window and visibility expiry", async () => {
    const context = fixture();
    const input = command(INITIAL_TIME);
    const original = await context.service.admin.send(input);
    context.now.mockImplementation(() => new Date(Date.parse(INITIAL_TIME) + NOTIFICATION_MAX_LIFETIME_MS + 1));
    expect(await context.service.admin.send(input)).toEqual(original);
    expect(context.repo.publishAtomically).toHaveBeenCalledTimes(1);
    await expect(context.service.admin.send({ ...input, requestKey: "new-event" })).rejects.toMatchObject({ code: "notification_request_expired" });
  });

  test("changed content cannot replace a committed request", async () => {
    const context = fixture();
    const input = command(INITIAL_TIME);
    const original = await context.service.admin.send(input);
    await expect(context.service.admin.send({ ...input, category: "account" })).rejects.toMatchObject({ code: "notification_idempotency_conflict" });
    expect(await context.service.admin.findByRequest({ requestKey: input.requestKey })).toEqual(original);
    expect(context.repo.publishAtomically).toHaveBeenCalledTimes(1);
  });

  test("a lost commit response recovers the original result without a second write", async () => {
    const context = fixture();
    context.repo.publishAtomically.mockImplementationOnce(async (input) => {
      await context.commit(input);
      throw new Error("D1 response lost after commit");
    });
    const input = command(INITIAL_TIME);
    const result = await context.service.admin.send(input);
    expect(await context.service.admin.findByRequest({ requestKey: input.requestKey })).toEqual(result);
    expect(context.repo.publishAtomically).toHaveBeenCalledTimes(1);
    expect(context.records.size).toBe(1);
  });

  test("an unreadable original key cannot be treated as a new publication", async () => {
    const context = fixture();
    context.repo.findByRequest.mockRejectedValueOnce(new Error("D1 unavailable"));
    await expect(context.service.admin.send(command(INITIAL_TIME))).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    expect(context.repo.publishAtomically).not.toHaveBeenCalled();
  });

  test.each([
    "notification_snapshot_capacity_exceeded", "notification_team_unavailable",
    "notification_recipient_unavailable", "notification_request_expired",
  ] as const)("a definite repository rejection preserves %s", async (code) => {
    const context = fixture();
    context.repo.publishAtomically.mockResolvedValueOnce({ status: "rejected", code });
    await expect(context.service.admin.send(command(INITIAL_TIME))).rejects.toMatchObject({ code });
    expect(context.records.size).toBe(0);
  });

  test("an uncertain uncommitted write returns the stable domain failure", async () => {
    const context = fixture();
    context.repo.publishAtomically.mockRejectedValueOnce(new Error("D1 SQL details"));
    await expect(context.service.admin.send(command(INITIAL_TIME))).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    expect(context.records.size).toBe(0);
  });

  test("a competing committed request is compared before reporting a rejection", async () => {
    const context = fixture();
    context.repo.publishAtomically.mockImplementationOnce(async (input) => {
      await context.commit({ ...input, request: { ...input.request, command: { ...input.request.command, category: "account" } } });
      return { status: "rejected", code: "notification_snapshot_capacity_exceeded" };
    });
    await expect(context.service.admin.send(command(INITIAL_TIME))).rejects.toMatchObject({ code: "notification_idempotency_conflict" });
    expect(context.records.size).toBe(1);
  });

  test("a failed recovery read never reports a definite absence or success", async () => {
    const context = fixture();
    context.repo.findByRequest.mockResolvedValueOnce(null).mockRejectedValueOnce(new Error("D1 read failed"));
    await expect(context.service.admin.send(command(INITIAL_TIME))).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    expect(context.records.size).toBe(1);
  });

  test("inbox storage failures remain failures rather than an empty inbox or a missing receipt", async () => {
    const context = fixture();
    context.repo.listInbox.mockRejectedValueOnce(new Error("D1 SQL details"));
    context.repo.markRead.mockRejectedValueOnce(new Error("D1 SQL details"));
    await expect(context.service.inbox.list({ locale: LOCALES[0] })).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    await expect(context.service.inbox.markRead({ notificationId: "notification" })).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
  });

  test("the injected feedback capability fixes its namespace and original contact binding", async () => {
    const context = fixture();
    const input = {
      requestKey: "original-contact", requestedAt: INITIAL_TIME, userId: "submitter", category: "account" as const,
      content: command(INITIAL_TIME).content, feedbackContext: { feedbackId: "feedback", contactId: "original-contact" },
    };
    const published = await context.service.publisher.publishUserNotification(input);
    expect(await context.service.publisher.getNotificationByRequest({ requestKey: input.requestKey })).toEqual(published);
    expect(await context.service.admin.findByRequest({ requestKey: input.requestKey })).toBeNull();
    await expect(context.service.publisher.publishUserNotification({ ...input, feedbackContext: { ...input.feedbackContext, feedbackId: "another-feedback" } }))
      .rejects.toMatchObject({ code: "notification_idempotency_conflict" });
    expect(context.repo.publishAtomically).toHaveBeenCalledTimes(1);
  });

  test("a reused service resolves the current personal identity and selects historical text", async () => {
    const context = fixture();
    const input = command(INITIAL_TIME);
    context.repo.listInbox.mockResolvedValue([{
      notificationId: "ntf_000000000000000000000001", status: "completed", publishedAt: INITIAL_TIME,
      expiresAt: "2026-11-04T00:00:00.000Z", recipientCount: 1,
      category: input.category, content: input.content, readAt: null,
    }]);
    context.access.requirePersonalUser.mockResolvedValueOnce("first-user").mockResolvedValueOnce("second-user");
    const page = await context.service.inbox.list({ locale: LOCALES[LOCALES.length - 1] });
    expect(page.items[0]).toMatchObject({ title: "Title", body: "Body", readAt: null });
    await context.service.inbox.list({ locale: LOCALES[0] });
    expect(context.repo.listInbox.mock.calls.map(([query]) => query.userId)).toEqual(["first-user", "second-user"]);
  });
});

function fixture({ actorId = "admin", instant = INITIAL_TIME }: { actorId?: string; instant?: string } = {}) {
  const records = new Map<string, AdminNotification>();
  const now = vi.fn(() => new Date(instant));
  const access = {
    requireAdmin: vi.fn<NotificationAccess["requireAdmin"]>(async () => actorId),
    requirePersonalUser: vi.fn<NotificationAccess["requirePersonalUser"]>(async () => "personal-user"),
  };
  const repo = {
    findByRequest: vi.fn<NotificationRepo["findByRequest"]>(async (key) => records.get(JSON.stringify(key)) ?? null),
    publishAtomically: vi.fn<NotificationRepo["publishAtomically"]>(commit),
    countRecipients: vi.fn<NotificationRepo["countRecipients"]>(async () => 1),
    listPublications: vi.fn<NotificationRepo["listPublications"]>(async () => [...records.values()]),
    inspectPublication: vi.fn<NotificationRepo["inspectPublication"]>(async ({ notificationId }) => [...records.values()].find((record) => record.notificationId === notificationId) ?? null),
    listInbox: vi.fn<NotificationRepo["listInbox"]>(async () => []),
    countUnread: vi.fn<NotificationRepo["countUnread"]>(async () => 0),
    markRead: vi.fn<NotificationRepo["markRead"]>(async () => null),
    cleanupExpired: vi.fn<NotificationRepo["cleanupExpired"]>(async () => ({ receiptsDeleted: 0, notificationsDeleted: 0 })),
  } satisfies NotificationRepo;
  return { service: createNotificationService({ repo, access, now }), repo, access, now, records, commit };

  async function commit({ request, now: publishedAt, expiresAt }: Parameters<NotificationRepo["publishAtomically"]>[0]): Promise<NotificationPublishResult> {
    const { command: input, ...source } = request;
    records.set(JSON.stringify({ sourceNamespace: source.sourceNamespace, requestKey: input.requestKey }), {
      ...source, ...input, notificationId: `ntf_${String(records.size + 1).padStart(24, "0")}`, status: "completed",
      publishedAt: publishedAt.toISOString(), expiresAt: expiresAt.toISOString(), recipientCount: 1,
      explicitExpiresAt: input.expiresAt ?? null,
    });
    return { status: "committed" };
  }
}

function command(requestedAt: string): NotificationCommand {
  return {
    requestKey: "original-event", requestedAt, recipients: { type: "all-users" }, category: "system",
    content: { sourceLocale: LOCALES[0], variants: [{ locale: LOCALES[0], title: "Title", body: "Body" }] },
  };
}
