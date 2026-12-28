/** @aiPurpose Prove notification atomicity, fixed snapshots and personal isolation using real workerd D1. */
import { count, eq } from "drizzle-orm";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SYSTEM_ROLES_ENUM, TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { userTable, teamTable, teamMembershipTable } from "@xsaas/app/db/schema.ts";
import { notificationTable, notificationReceiptTable } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import type { NotificationCommand, NotificationRecipients, NotificationService } from "@xsaas/saas-server/modules/notifications/index.ts";

const runtime = vi.hoisted(() => ({
  db: undefined as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> | undefined,
  userId: "",
}));
vi.mock("@xsaas/saas-cloudflare/database/index.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/saas-cloudflare/database/index.ts")>();
  return { ...original, getDB: () => runtime.db ?? original.getDB() };
});
vi.mock("@xsaas/saas-server/composition/identity/current-session.ts", () => ({
  requireAdmin: async () => ({ userId: runtime.userId }),
  getCurrentSession: async () => runtime.userId ? ({ userId: runtime.userId }) : null,
}));

const { getDB } = await vi.importActual<typeof import("@xsaas/saas-cloudflare/database/index.ts")>("@xsaas/saas-cloudflare/database/index.ts");
const { createNotificationRepo } = await import("@xsaas/saas-server/modules/notifications/repository/index.ts");
const { createApplicationNotificationService } = await import("@xsaas/saas-server/composition/communications/notifications.ts");
const { NOTIFICATION_RECIPIENT_LIMIT, NOTIFICATION_MAX_LIFETIME_MS } = await import("@xsaas/saas-server/modules/notifications/policy/index.ts");
const { isMembershipCurrentlyActive } = await import("@xsaas/saas-server/modules/teams/policy/index.ts");
const { getWorkspacePermissions } = await import("@xsaas/saas-server/modules/workspaces/policy/index.ts");

let adminId = "";
let notifications: NotificationService;

beforeEach(async () => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  runtime.db = getDB();
  await runtime.db.delete(notificationReceiptTable);
  await runtime.db.delete(notificationTable);
  await runtime.db.delete(teamMembershipTable);
  await runtime.db.delete(teamTable);
  await runtime.db.delete(userTable);
  adminId = await createUser(ROLES_ENUM.ADMIN);
  runtime.userId = adminId;
  notifications = createApplicationNotificationService();
});

describe("atomic notification publications on real D1", () => {
  test("identical racing requests commit exactly one complete snapshot", async () => {
    const userId = await createUser();
    const input = command({ type: "user", userId });
    const results = await Promise.all([notifications.admin.send(input), notifications.admin.send(input)]);
    expect(results[0]).toEqual(results[1]);
    expect(results[0]).toMatchObject({ status: "completed", recipientCount: 1 });
    expect(await rows()).toEqual({ notifications: 1, receipts: 1 });
    expect(await notifications.admin.findByRequest({ requestKey: input.requestKey })).toEqual(results[0]);
    const reordered = { recipients: input.recipients, content: input.content, requestedAt: input.requestedAt, category: input.category, requestKey: input.requestKey };
    expect(await notifications.admin.send(reordered)).toEqual(results[0]);
  });

  test("different-input race has one winner and cannot expand the winner's recipients", async () => {
    const firstUserId = await createUser();
    const secondUserId = await createUser();
    const input = command({ type: "user", userId: firstUserId });
    const changed = { ...input, recipients: { type: "user", userId: secondUserId } as const };
    const results = await Promise.allSettled([notifications.admin.send(input), notifications.admin.send(changed)]);
    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    expect(results.find((result) => result.status === "rejected")).toMatchObject({ reason: { code: "notification_idempotency_conflict" } });
    const [record] = await db().select().from(notificationTable);
    const receipts = await db().select().from(notificationReceiptTable);
    expect(record.recipientCount).toBe(1);
    expect(receipts.map((receipt) => receipt.userId)).toEqual(record.recipients.type === "user" ? [record.recipients.userId] : []);
    expect(await rows()).toEqual({ notifications: 1, receipts: 1 });
  });

  test("source additions after a completed key do not enumerate or add recipients", async () => {
    const input = command({ type: "all-users" });
    const published = await notifications.admin.send(input);
    await createUser();
    expect(await notifications.admin.send(input)).toEqual(published);
    expect(await rows()).toEqual({ notifications: 1, receipts: 1 });
    const fresh = await notifications.admin.send({ ...input, requestKey: crypto.randomUUID() });
    expect(fresh.recipientCount).toBe(2);
  });

  test("team eligibility is reselected at publication, then fixed across membership changes", async () => {
    const firstUserId = await createUser();
    const secondUserId = await createUser();
    const [team] = await db().insert(teamTable).values({ name: "Shared", slug: crypto.randomUUID() }).returning();
    const input = command({ type: "team", teamId: team.id });
    expect(await notifications.admin.previewRecipients({ recipients: input.recipients })).toMatchObject({ eligibleCount: 0 });
    const empty = await notifications.admin.send({ ...input, requestKey: crypto.randomUUID() });
    expect(empty.recipientCount).toBe(0);
    await db().insert(teamMembershipTable).values({ teamId: team.id, userId: firstUserId, roleId: SYSTEM_ROLES_ENUM.MEMBER });
    const first = await notifications.admin.send(input);
    expect(first.recipientCount).toBe(1);
    await db().update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, team.id));
    await db().insert(teamMembershipTable).values({ teamId: team.id, userId: secondUserId, roleId: SYSTEM_ROLES_ENUM.MEMBER });
    expect(await notifications.admin.send(input)).toEqual(first);
    const receipts = await db().select().from(notificationReceiptTable).where(eq(notificationReceiptTable.notificationId, first.notificationId));
    expect(receipts.map((receipt) => receipt.userId)).toEqual([firstUserId]);
  });

  test("unavailable user or team leaves no parent and no receipts", async () => {
    const bannedId = await createUser();
    await db().update(userTable).set({ bannedAt: new Date() }).where(eq(userTable.id, bannedId));
    await expect(notifications.admin.send(command({ type: "user", userId: bannedId }))).rejects.toMatchObject({ code: "notification_recipient_unavailable" });
    await expect(notifications.admin.send(command({ type: "team", teamId: "absent" }))).rejects.toMatchObject({ code: "notification_team_unavailable" });
    expect(await rows()).toEqual({ notifications: 0, receipts: 0 });
  });

  test("a real SQL error after both inserts rolls the entire D1 batch back", async () => {
    const client = db().$client;
    const original = client.batch.bind(client);
    vi.spyOn(client, "batch").mockImplementationOnce(async (statements) => original([
      ...statements,
      client.prepare('insert into notification_receipt ("notificationId", "userId", "createdAt") values (?, ?, ?)').bind("missing-parent", adminId, Date.now()),
    ]));
    await expect(notifications.admin.send(command({ type: "all-users" }))).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    expect(await rows()).toEqual({ notifications: 0, receipts: 0 });
  });

  test("a lost batch response recovers the committed publication from the original key", async () => {
    const client = db().$client;
    const original = client.batch.bind(client);
    vi.spyOn(client, "batch").mockImplementationOnce(async (statements) => {
      await original(statements);
      throw new Error("lost transport response");
    });
    const input = command({ type: "all-users" });
    const published = await notifications.admin.send(input);
    expect(await notifications.admin.findByRequest({ requestKey: input.requestKey })).toEqual(published);
    expect(await rows()).toEqual({ notifications: 1, receipts: 1 });
  });

  test("failed primary lookup is unknown and never treated as a missing request", async () => {
    const input = command({ type: "all-users" });
    const client = db().$client;
    const original = client.prepare.bind(client);
    vi.spyOn(client, "prepare").mockImplementationOnce(original)
      .mockImplementationOnce(() => { throw new Error("primary unavailable"); });
    await expect(notifications.admin.send(input)).rejects.toMatchObject({ code: "notification_temporarily_unavailable" });
    expect(await rows()).toEqual({ notifications: 0, receipts: 0 });
  });

  test("the measured capacity boundary completes and the next candidate rejects atomically", async () => {
    const start = Date.now();
    for (let index = 1; index < NOTIFICATION_RECIPIENT_LIMIT; index += 10) {
      await db().insert(userTable).values(Array.from({ length: Math.min(10, NOTIFICATION_RECIPIENT_LIMIT - index) }, () => ({ role: ROLES_ENUM.USER })));
    }
    const input = command({ type: "all-users" });
    expect(await notifications.admin.previewRecipients({ recipients: input.recipients })).toMatchObject({ eligibleCount: NOTIFICATION_RECIPIENT_LIMIT, countIsLowerBound: false, capacityExceeded: false });
    const published = await notifications.admin.send(input);
    expect(published.recipientCount).toBe(NOTIFICATION_RECIPIENT_LIMIT);
    await createUser();
    expect(await notifications.admin.previewRecipients({ recipients: input.recipients })).toMatchObject({ eligibleCount: NOTIFICATION_RECIPIENT_LIMIT + 1, capacityExceeded: true });
    await expect(notifications.admin.send({ ...input, requestKey: crypto.randomUUID() })).rejects.toMatchObject({ code: "notification_snapshot_capacity_exceeded" });
    expect(await notifications.admin.send(input)).toEqual(published);
    expect(await rows()).toEqual({ notifications: 1, receipts: NOTIFICATION_RECIPIENT_LIMIT });
    console.info(`Notification capacity ${NOTIFICATION_RECIPIENT_LIMIT}: real D1 boundary and overflow verified in ${Date.now() - start}ms`);
  });

  test("primary replay precedes expiry/window rules, retention deletion cannot resurrect old events", async () => {
    const input = command({ type: "all-users" });
    const published = await notifications.admin.send(input);
    const future = Date.now() + NOTIFICATION_MAX_LIFETIME_MS + 1_000;
    vi.spyOn(Date, "now").mockReturnValue(future);
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(future);
    expect(await notifications.admin.send(input)).toEqual(published);
    expect(await notifications.inbox.countUnread()).toBe(0);
    expect(await createApplicationNotificationService().publisher.getNotificationByRequest({ requestKey: "unknown" })).toBeNull();
    expect(await notifications.maintenance.cleanupExpired()).toEqual({ receiptsDeleted: 1, notificationsDeleted: 1 });
    expect(await notifications.admin.findByRequest({ requestKey: input.requestKey })).toBeNull();
    await expect(notifications.admin.send(input)).rejects.toMatchObject({ code: "notification_request_expired" });
    expect(await rows()).toEqual({ notifications: 0, receipts: 0 });
    vi.useRealTimers();
  });

  test("membership SQL exactly matches existing shared/personal owner rules", async () => {
    const now = new Date();
    const ownerId = await createUser();
    const foreignId = await createUser();
    const [team] = await db().insert(teamTable).values({ name: "Personal", slug: crypto.randomUUID(), personalOwnerId: ownerId }).returning();
    const cases = [
      { userId: ownerId, isActive: 1, expiresAt: null, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: foreignId, isActive: 1, expiresAt: null, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 0, expiresAt: null, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 1, expiresAt: new Date(now.getTime() + 60_000), isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 1, expiresAt: now, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 1, expiresAt: new Date(now.getTime() - 1_000), isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 1, expiresAt: null, isSystemRole: 0, roleId: SYSTEM_ROLES_ENUM.OWNER },
      { userId: ownerId, isActive: 1, expiresAt: null, isSystemRole: 1, roleId: SYSTEM_ROLES_ENUM.MEMBER },
    ];
    for (const personalOwnerId of [ownerId, null]) {
      await db().update(teamTable).set({ personalOwnerId }).where(eq(teamTable.id, team.id));
      for (const membership of cases) {
        await db().delete(teamMembershipTable).where(eq(teamMembershipTable.teamId, team.id));
        await db().insert(teamMembershipTable).values({ ...membership, teamId: team.id });
        const active = isMembershipCurrentlyActive({ ...membership, personalOwnerId });
        const allowed = personalOwnerId === null || getWorkspacePermissions({ personalOwnerId, ...membership,
          isSystemRole: membership.isSystemRole === 1, permissions: [TEAM_PERMISSIONS.ACCESS_DASHBOARD] }).length > 0;
        const selected = await createNotificationRepo({ db: db() }).countRecipients({ recipients: { type: "team", teamId: team.id }, now });
        expect(selected).toBe(active && allowed ? 1 : 0);
      }
    }
  });

  test("personal read state is isolated, repeat reads retain the first time and expiry hides receipts", async () => {
    const userId = await createUser();
    const published = await notifications.admin.send(command({ type: "all-users" }));
    const otherId = await createUser();
    runtime.userId = otherId;
    expect(await notifications.inbox.countUnread()).toBe(0);
    await expect(notifications.inbox.markRead({ notificationId: published.notificationId })).rejects.toMatchObject({ code: "notification_not_found" });
    runtime.userId = userId;
    expect(await notifications.inbox.countUnread()).toBe(1);
    const list = await notifications.inbox.list({ locale: LOCALES[1] ?? LOCALES[0] });
    expect(list.items[0]).toMatchObject({ title: "Title", body: "Body", readAt: null });
    const first = await notifications.inbox.markRead({ notificationId: published.notificationId });
    expect(await notifications.inbox.markRead({ notificationId: published.notificationId })).toEqual(first);
    expect(await notifications.inbox.countUnread()).toBe(0);
    runtime.userId = adminId;
    expect(await notifications.inbox.countUnread()).toBe(1);
    expect((await notifications.inbox.list({ locale: LOCALES[0] })).items[0].readAt).toBeNull();
    runtime.userId = userId;
    await db().update(notificationTable).set({ expiresAt: new Date(0) });
    expect((await notifications.inbox.list({ locale: LOCALES[0] })).items).toHaveLength(0);
    await expect(notifications.inbox.markRead({ notificationId: published.notificationId })).rejects.toMatchObject({ code: "notification_not_found" });
  });

  test("bounded keyset cursors bind owner/filter and admin inspection preserves source", async () => {
    const published = await notifications.admin.send(command({ type: "all-users" }));
    await notifications.admin.send(command({ type: "all-users" }));
    await db().update(notificationTable).set({ publishedAt: new Date(published.publishedAt) });
    const first = await notifications.inbox.list({ locale: LOCALES[0], limit: 1 });
    expect(first.items).toHaveLength(1);
    expect(first.nextCursor).not.toBeNull();
    const second = await notifications.inbox.list({ locale: LOCALES[0], limit: 1, cursor: first.nextCursor! });
    expect(second.items[0].notificationId).not.toBe(first.items[0].notificationId);
    await expect(notifications.inbox.list({ locale: LOCALES[0], unreadOnly: true, cursor: first.nextCursor! })).rejects.toMatchObject({ code: "notification_invalid_input" });
    const records = await notifications.admin.list({ limit: 1 });
    expect(records.nextCursor).not.toBeNull();
    const nextRecords = await notifications.admin.list({ limit: 1, cursor: records.nextCursor! });
    expect(records.items[0].notificationId).toBe(first.items[0].notificationId);
    expect(nextRecords.items[0].notificationId).toBe(second.items[0].notificationId);
    expect(nextRecords.nextCursor).toBeNull();
    expect(await notifications.admin.inspect({ notificationId: records.items[0].notificationId })).toMatchObject({ sourceNamespace: "admin", actorUserId: adminId });
    runtime.userId = await createUser();
    await expect(notifications.inbox.list({ locale: LOCALES[0], cursor: first.nextCursor! })).rejects.toMatchObject({ code: "notification_invalid_input" });
    await expect(notifications.admin.list()).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  test("feedback publisher fixes namespace/context/category and parent/user cleanup cascades", async () => {
    const userId = await createUser();
    const input = command({ type: "user", userId });
    const contactId = crypto.randomUUID();
    const published = await createApplicationNotificationService().publisher.publishUserNotification({
      requestKey: contactId, requestedAt: input.requestedAt, userId, category: "account", content: input.content,
      feedbackContext: { contactId, feedbackId: crypto.randomUUID() },
    });
    expect(await createApplicationNotificationService().publisher.getNotificationByRequest({ requestKey: contactId })).toEqual(published);
    expect(await notifications.admin.findByRequest({ requestKey: contactId })).toBeNull();
    await db().delete(userTable).where(eq(userTable.id, userId));
    expect(await rows()).toEqual({ notifications: 1, receipts: 0 });
    await db().delete(notificationTable).where(eq(notificationTable.id, published.notificationId));
    expect(await rows()).toEqual({ notifications: 0, receipts: 0 });
  });
});

function db() {
  if (!runtime.db) {
    throw new Error("Test database is not initialized");
  }
  return runtime.db;
}

async function createUser(role: "admin" | "user" = ROLES_ENUM.USER): Promise<string> {
  const [user] = await db().insert(userTable).values({ role }).returning({ id: userTable.id });
  return user.id;
}

function command(recipients: NotificationRecipients): NotificationCommand {
  return { requestKey: crypto.randomUUID(), requestedAt: new Date().toISOString(), recipients, category: "system",
    content: { sourceLocale: LOCALES[0], variants: [{ locale: LOCALES[0], title: "Title", body: "Body" }] } };
}

async function rows(): Promise<{ notifications: number; receipts: number }> {
  const [notifications, receipts] = await Promise.all([
    db().select({ value: count() }).from(notificationTable), db().select({ value: count() }).from(notificationReceiptTable),
  ]);
  return { notifications: notifications[0].value, receipts: receipts[0].value };
}
