/** @aiPurpose Persist immutable verification enrollments and fairly scan unfinished registration facts. */
import "server-only";
import { and, asc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { promotionEnrollmentTable, promotionRegistrationTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { OnboardingRepo } from "./contracts";

/** @aiPurpose D1 adapter for onboarding policy. @aiUsage Construct at composition; reads are fresh because mutations must be visible in the same request. */
export function createD1OnboardingRepo({ db }: { db: ReturnType<typeof getDB> }): OnboardingRepo {
  return {
    async readRegistration({ userId }) {
      const [row] = await db.select({ registration: promotionRegistrationTable, user: userTable })
        .from(promotionRegistrationTable).innerJoin(userTable, eq(userTable.id, promotionRegistrationTable.userId))
        .where(eq(promotionRegistrationTable.userId, userId)).limit(1);
      if (!row) {
        return null;
      }
      return { ...row.registration, verified: Boolean(row.user.emailVerified), suspended: Boolean(row.user.bannedAt) };
    },
    async saveEnrollments({ userId, workspaceId, enrollments }) {
      const workspaceWrite = db.update(promotionRegistrationTable).set({ personalWorkspaceId: workspaceId })
        .where(and(eq(promotionRegistrationTable.userId, userId), isNull(promotionRegistrationTable.personalWorkspaceId)));
      const inserts = enrollments.map((enrollment) => db.insert(promotionEnrollmentTable).values({
        userId: enrollment.userId, campaignId: enrollment.campaignId, ruleKey: enrollment.ruleKey,
        campaignRevision: enrollment.campaignRevision, sourceKind: enrollment.sourceKind, sourceId: enrollment.sourceId,
        targetUserId: enrollment.targetUserId, workspaceId: enrollment.targetWorkspaceId, startsAt: enrollment.startsAt,
        claimId: null, rejectionCode: null, paymentsUntil: enrollment.paymentsUntil, createdAt: enrollment.createdAt,
      }).onConflictDoNothing({ target: [promotionEnrollmentTable.userId, promotionEnrollmentTable.campaignId, promotionEnrollmentTable.ruleKey] }));
      await db.batch([workspaceWrite, ...inserts]);
    },
    async listEnrollments({ userId }) {
      const rows = await db.select().from(promotionEnrollmentTable).where(eq(promotionEnrollmentTable.userId, userId))
        .orderBy(asc(promotionEnrollmentTable.createdAt), asc(promotionEnrollmentTable.enrollmentId));
      return rows.flatMap((row) => {
        const sourceKind = row.sourceKind;
        if (sourceKind !== "onboarding" && sourceKind !== "referral_registration" && sourceKind !== "payment") {
          return [];
        }
        return [{
          enrollmentId: row.enrollmentId, userId: row.userId, campaignId: row.campaignId,
          campaignRevision: row.campaignRevision, ruleKey: row.ruleKey, sourceKind, sourceId: row.sourceId,
          targetUserId: row.targetUserId, targetWorkspaceId: row.workspaceId, startsAt: row.startsAt,
          createdAt: row.createdAt, claimId: row.claimId, rejectionCode: row.rejectionCode, paymentsUntil: row.paymentsUntil,
        }];
      });
    },
    async recordRejection({ enrollmentId, code }) {
      await db.update(promotionEnrollmentTable).set({ rejectionCode: code })
        .where(and(eq(promotionEnrollmentTable.enrollmentId, enrollmentId), isNull(promotionEnrollmentTable.claimId)));
    },
    async complete({ userId, now }) {
      await db.update(promotionRegistrationTable).set({ processedAt: now })
        .where(and(eq(promotionRegistrationTable.userId, userId), isNull(promotionRegistrationTable.processedAt)));
    },
    async touch({ userId, now }) {
      await db.update(promotionRegistrationTable).set({ lastAttemptAt: now })
        .where(eq(promotionRegistrationTable.userId, userId));
    },
    async listPending({ limit }) {
      const rows = await db.select({ userId: promotionRegistrationTable.userId }).from(promotionRegistrationTable)
        .innerJoin(userTable, eq(userTable.id, promotionRegistrationTable.userId))
        .where(and(isNull(promotionRegistrationTable.processedAt), isNotNull(promotionRegistrationTable.verifiedAt),
          isNotNull(promotionRegistrationTable.offersJson), eq(userTable.emailVerified, true), isNull(userTable.bannedAt)))
        .orderBy(asc(sql`coalesce(${promotionRegistrationTable.lastAttemptAt}, 0)`),
          asc(promotionRegistrationTable.registeredAt), asc(promotionRegistrationTable.registrationId)).limit(limit);
      return rows.map((row) => row.userId);
    },
  };
}

