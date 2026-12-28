/** @aiPurpose Execute native onboarding Drizzle writes and recovery selection against SQLite, without claiming workerd concurrency evidence. */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/d1";
import { getTableConfig } from "drizzle-orm/sqlite-core";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { promotionEnrollmentTable, promotionRegistrationTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createD1OnboardingRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { NewOnboardingEnrollment } from "./ports";

const runtime = vi.hoisted(() => ({ db: undefined as unknown }));
vi.mock("server-only", () => ({}));

const NOW = Date.UTC(2026, 10, 1, 12);
let sqlite: DatabaseSync;

beforeEach(() => {
  sqlite = new DatabaseSync(":memory:");
  for (const table of [userTable, promotionRegistrationTable, promotionEnrollmentTable]) {
    const config = getTableConfig(table);
    sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) =>
      `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
    for (const index of config.indexes) {
      const columns = index.config.columns.map((column) => {
        if (!("name" in column)) {
          throw new Error("Fixture requires plain index columns");
        }
        return `"${column.name}"`;
      });
      sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${columns.join(",")})`);
    }
  }
  // Transport stub executes the production SQL; D1 sessions and cross-request races remain integration responsibilities.
  const client = {
    prepare,
    async batch(statements: ReturnType<typeof prepare>[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) {
          results.push(await statement.run());
        }
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  runtime.db = drizzle(client as unknown as D1DatabaseSession);
});

afterEach(() => sqlite.close());

describe("PB-RECOVERY-01: native onboarding store transitions", () => {
  test("registration, personal target and enrolled rule remain fixed across replay/revision changes", async () => {
    seed({ userId: "user" });
    const store = createD1OnboardingRepo({ db: runtime.db as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> });
    await store.saveEnrollments({ userId: "user", workspaceId: "personal", enrollments: [enrollment()] });
    const first = await store.listEnrollments({ userId: "user" });
    await store.saveEnrollments({ userId: "user", workspaceId: "replacement", enrollments: [{
      ...enrollment(), campaignRevision: 99, targetWorkspaceId: "replacement", startsAt: NOW + 86_400_000,
    }] });
    expect(await store.listEnrollments({ userId: "user" })).toEqual(first);
    expect((await store.readRegistration({ userId: "user" }))?.personalWorkspaceId).toBe("personal");
    expect(first[0]).toMatchObject({ campaignRevision: 1, startsAt: NOW, targetWorkspaceId: "personal" });
  });

  test("workspace fill and all sibling enrollments roll back on a later write failure", async () => {
    seed({ userId: "user" });
    sqlite.exec("CREATE TRIGGER reject_late_enrollment BEFORE INSERT ON promotion_enrollment WHEN NEW.ruleKey = 'late' BEGIN SELECT RAISE(ABORT, 'later enrollment failed'); END");
    const store = createD1OnboardingRepo({ db: runtime.db as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> });
    await expect(store.saveEnrollments({ userId: "user", workspaceId: "personal", enrollments: [enrollment(), { ...enrollment(), ruleKey: "late" }] })).rejects.toThrow();
    expect(await store.listEnrollments({ userId: "user" })).toEqual([]);
    expect((await store.readRegistration({ userId: "user" }))?.personalWorkspaceId).toBeNull();
  });

  test("a late rejection cannot change an already linked claim; completion time is write-once", async () => {
    seed({ userId: "user" });
    const store = createD1OnboardingRepo({ db: runtime.db as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> });
    await store.saveEnrollments({ userId: "user", workspaceId: "personal", enrollments: [enrollment()] });
    const [row] = await store.listEnrollments({ userId: "user" });
    await store.recordRejection({ enrollmentId: row.enrollmentId, code: "not_ready" });
    sqlite.prepare("UPDATE promotion_enrollment SET claimId = ?, rejectionCode = NULL WHERE enrollmentId = ?").run("original-claim", row.enrollmentId);
    await store.recordRejection({ enrollmentId: row.enrollmentId, code: "budget_exhausted" });
    expect(await store.listEnrollments({ userId: "user" })).toMatchObject([{ claimId: "original-claim", rejectionCode: null }]);
    await store.complete({ userId: "user", now: NOW + 1000 });
    await store.complete({ userId: "user", now: NOW + 2000 });
    expect((await store.readRegistration({ userId: "user" }))?.processedAt).toBe(NOW + 1000);
    expect(await store.listPending({ limit: 10 })).toEqual([]);
  });

  test("fair bounded scans rotate a temporarily blocked oldest account and only select verified unfinished facts", async () => {
    seed({ userId: "oldest", registeredAt: NOW - 10_000 });
    seed({ userId: "next", registeredAt: NOW - 5000 });
    seed({ userId: "unverified", canonicalVerified: false });
    seed({ userId: "banned", banned: true });
    seed({ userId: "missing-anchor", verifiedAt: null });
    seed({ userId: "missing-snapshot", offersJson: null });
    seed({ userId: "complete", processedAt: NOW });
    const store = createD1OnboardingRepo({ db: runtime.db as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> });
    expect(await store.listPending({ limit: 1 })).toEqual(["oldest"]);
    await store.touch({ userId: "oldest", now: NOW + 1 });
    expect(await store.listPending({ limit: 1 })).toEqual(["next"]);
    expect(await store.listPending({ limit: 10 })).toEqual(["next", "oldest"]);
  });

  test("payment deadline and buyer registration facts survive reads without substituting a new target or time", async () => {
    seed({ userId: "user" });
    const store = createD1OnboardingRepo({ db: runtime.db as ReturnType<typeof import("@xsaas/saas-cloudflare/database/index.ts").getDB> });
    const terms = { ...enrollment(), sourceKind: "payment" as const, targetUserId: "inviter", targetWorkspaceId: "inviter-personal", paymentsUntil: NOW + 90 * 86_400_000 };
    await store.saveEnrollments({ userId: "user", workspaceId: "personal", enrollments: [terms] });
    expect(await store.listEnrollments({ userId: "user" })).toMatchObject([terms]);
    expect((await store.readRegistration({ userId: "user" }))?.registeredAt).toBe(NOW - 1000);
    expect(await store.readRegistration({ userId: "legacy" })).toBeNull();
  });
});

function seed({ userId, registeredAt = NOW - 1000, verifiedAt = NOW, offersJson = "[]", canonicalVerified = true, banned = false, processedAt = null }: {
  userId: string; registeredAt?: number; verifiedAt?: number | null; offersJson?: string | null;
  canonicalVerified?: boolean; banned?: boolean; processedAt?: number | null;
}) {
  sqlite.prepare("INSERT INTO user (id,createdAt,updatedAt,role,emailVerified,bannedAt) VALUES (?,?,?,?,?,?)")
    .run(userId, Math.floor(registeredAt / 1000), Math.floor(registeredAt / 1000), ROLES_ENUM.USER,
      canonicalVerified ? 1 : 0, banned ? Math.floor(NOW / 1000) : null);
  sqlite.prepare(`INSERT INTO promotion_registration (registrationId,userId,method,registeredAt,verifiedAt,offersJson,processedAt)
    VALUES (?,?,?,?,?,?,?)`).run(`registration-${userId}`, userId, "password", registeredAt, verifiedAt, offersJson, processedAt);
}

function enrollment(): NewOnboardingEnrollment {
  return { userId: "user", campaignId: "campaign", campaignRevision: 1, ruleKey: "welcome", sourceKind: "onboarding",
    sourceId: "registration-user", targetUserId: "user", targetWorkspaceId: "personal", startsAt: NOW, createdAt: NOW,
    paymentsUntil: null };
}

function prepare(query: string) {
  let bindings: SQLInputValue[] = [];
  const statement = {
    bind(...values: SQLInputValue[]) { bindings = values; return statement; },
    async raw() {
      const native = sqlite.prepare(query);
      native.setReturnArrays(true);
      return native.all(...bindings);
    },
    async first() { return sqlite.prepare(query).get(...bindings) ?? null; },
    async all() { return { results: sqlite.prepare(query).all(...bindings) }; },
    async run() {
      const result = sqlite.prepare(query).run(...bindings);
      return { success: true, results: [], meta: { changes: Number(result.changes) } };
    },
  };
  return statement;
}
