/** @aiPurpose Prove discovered inbox reads share domain query rules on isolated synthetic workerd D1 fixtures. */
import { env } from "cloudflare:workers";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { relations, userTable } from "@xsaas/app/db/schema.ts";
import { notificationTable, notificationReceiptTable } from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { translateMessage } from "@xsaas/i18n/translator.ts";
import { createNotificationRepo } from "@xsaas/saas-server/modules/notifications/repository/index.ts";
import { createDatabaseInspectorRepo } from "@xsaas/saas-server/modules/diagnostics/repository/index.ts";
import { createDatabaseInspector } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { DATABASE_SCENARIO_IDS } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";
import { NOTIFICATION_PAGE_LIMITS } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";

test("automatic discovery, native graph and actual inbox execution share ownership, visibility, codecs and cursor rules", async () => {
  const db = getDB();
  const runId = crypto.randomUUID();
  const now = new Date();
  const users = await db.insert(userTable).values([
    { email: `inspection-owner-${runId}@example.test` }, { email: `inspection-other-${runId}@example.test` },
  ]).returning({ id: userTable.id });
  const [owner, other] = users;
  const notificationIds: string[] = [];
  const clock = { now: () => now, monotonic: () => performance.now(), createId: () => crypto.randomUUID() };
  const calls: string[] = [];
  const session = env.D1_DB.withSession("first-primary");
  const counted: D1DatabaseSession = {
    prepare(query) { calls.push(query); return session.prepare(query); },
    batch: (statements) => session.batch(statements), getBookmark: () => session.getBookmark(),
  };
  let acquired = 0;
  const empty = async () => ({ rows: [], truncated: false });
  const inspector = createDatabaseInspector({
    repo: createDatabaseInspectorRepo({ database() { acquired += 1; return drizzle(counted, { relations }); }, clock }),
    domains: { balances: empty, fulfillments: empty, featureChanges: empty }, clock,
    translate: async ({ locale }) => (key) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}` }),
  });

  try {
    for (const locale of LOCALES) {
      const catalog = await inspector.list({ locale });
      expect(catalog.map((query) => query.id)).toEqual(DATABASE_SCENARIO_IDS);
      const inbox = catalog.find((query) => query.id === "notification-inbox");
      expect(inbox?.tables).toEqual(["notification_receipt", "notification"]);
      expect(inbox?.title).not.toContain("Client.Admin");
      expect(inbox?.parameters.find((parameter) => parameter.name === "limit")).toMatchObject({ type: "number",
        minimum: NOTIFICATION_PAGE_LIMITS.min, maximum: NOTIFICATION_PAGE_LIMITS.max, defaultValue: String(NOTIFICATION_PAGE_LIMITS.default) });
      expect(inbox?.parameters.find((parameter) => parameter.name === "unreadOnly")?.options?.map((option) => option.value)).toEqual(["true", "false"]);
    }
    expect(acquired).toBe(0);
    expect(calls).toEqual([]);

    const records = await db.insert(notificationTable).values(Array.from({ length: 5 }, (_, index) => ({
      sourceNamespace: "admin", requestKey: `${runId}:${index}`, requestedAt: now, recipients: { type: "user" as const, userId: index === 4 ? other.id : owner.id },
      category: "system" as const, content: { sourceLocale: "en" as const, variants: [{ locale: "en" as const, title: "Synthetic notice", body: "private-fixture-body" }] },
      expiresAt: new Date(now.getTime() + (index === 2 ? -1 : 60_000)), publishedAt: index === 3 ? null : new Date(now.getTime() - 1000),
      recipientCount: 1, retainUntil: new Date(now.getTime() + 120_000),
    }))).returning();
    notificationIds.push(...records.map((record) => record.id));
    await db.insert(notificationReceiptTable).values(records.map((record, index) => ({
      notificationId: record.id, userId: index === 4 ? other.id : owner.id, createdAt: now, readAt: index === 1 ? now : null,
    })));
    const before = await snapshot();
    const native = await createNotificationRepo({ db }).listInbox({ userId: owner.id, now, limit: 10, boundary: null, unreadOnly: false });
    expect(native).toHaveLength(2);
    expect(native[0].content.variants[0].body).toBe("private-fixture-body");

    const execution = await inspector.explore({ id: "notification-inbox", parameters: { userId: owner.id, limit: "1" }, locale: "en",
      requestId: runId, diagnostics: "metrics-and-plan" });
    expect(execution.run.status).toBe("completed");
    expect(execution.result?.rows[0].notificationId).toBe(native[0].notificationId);
    expect(execution.result?.truncated).toBe(true);
    expect(execution.queryGraph.coverage).toBe("complete");
    expect(execution.queryGraph.joins[0].schemaRelationId).toBe("notification_receipt.notificationId->notification.id");
    expect(execution.graph.nodes.find((node) => node.entityId === "notification_receipt")?.identity)
      .toEqual({ columns: ["notificationId", "userId"], values: [native[0].notificationId, owner.id] });
    expect(execution.diagnostics.metricsCoverage).toBe("complete");
    expect(execution.diagnostics.summary.returnedSqlRows).toBe(2);
    expect(acquired).toBe(1);
    expect(calls.filter((query) => !query.startsWith("EXPLAIN QUERY PLAN "))).toHaveLength(1);
    expect(calls.filter((query) => query.startsWith("EXPLAIN QUERY PLAN "))).toHaveLength(1);
    expect(JSON.stringify(execution)).not.toContain("private-fixture-body");

    const unread = await inspector.run({ id: "notification-inbox", parameters: { userId: owner.id, unreadOnly: "true" }, locale: "en" });
    expect(unread.rows.map((row) => row.notificationId)).toEqual([records[0].id]);
    expect(unread.queryGraph?.conditions?.[0].sql).toContain('"notification_receipt"."readAt" is null');
    const boundary = { beforeAt: native[0].publishedAt, beforeId: native[0].notificationId };
    const next = await inspector.run({ id: "notification-inbox", parameters: { userId: owner.id, ...boundary }, locale: "en" });
    expect(next.rows.map((row) => row.notificationId)).toEqual([native[1].notificationId]);
    expect(await snapshot()).toEqual(before);
  } finally {
    await db.delete(notificationReceiptTable).where(inArray(notificationReceiptTable.userId, users.map((user) => user.id)));
    if (notificationIds.length > 0) {
      await db.delete(notificationTable).where(inArray(notificationTable.id, notificationIds));
    }
    await db.delete(userTable).where(inArray(userTable.id, users.map((user) => user.id)));
  }

  async function snapshot() {
    return { notifications: await db.select().from(notificationTable).where(inArray(notificationTable.id, notificationIds)),
      receipts: await db.select().from(notificationReceiptTable).where(inArray(notificationReceiptTable.userId, users.map((user) => user.id))) };
  }
}, 15_000);
