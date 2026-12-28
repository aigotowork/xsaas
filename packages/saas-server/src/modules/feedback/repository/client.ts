/** @aiPurpose Persist feedback keys, handling revisions and contact evidence with D1 conditional writes. */
import "server-only";
import { and, count, desc, eq, isNull } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { feedbackContactTable, feedbackSubmissionTable } from "@xsaas/saas-server/modules/feedback/storage/feedback-schema.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import type { FeedbackRepo } from "./contracts";

/** @aiPurpose Bind feedback persistence to the current D1 session. @aiUsage Construct within the request; unique-key conflicts and conditional updates retain D1 arbitration. */
export function createFeedbackRepo({ db }: { db: ReturnType<typeof getDB> }): FeedbackRepo {
  return {
    async findSubmissionByKey({ submissionKey }) {
      const [entry] = await db.select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.submissionKey, submissionKey)).limit(1);
      return entry;
    },
    async findSubmission({ feedbackId }) {
      const [entry] = await db.select().from(feedbackSubmissionTable).where(eq(feedbackSubmissionTable.id, feedbackId)).limit(1);
      return entry;
    },
    async insertSubmission({ submission, submitter, now }) {
      const inserted = await db.insert(feedbackSubmissionTable).values({
        ...submission, ...submitter, state: "new", revision: 0, createdAt: now, updatedAt: now,
      }).onConflictDoNothing({ target: feedbackSubmissionTable.submissionKey }).returning({ id: feedbackSubmissionTable.id });
      return inserted.length > 0;
    },
    async userExists({ userId }) {
      if (!userId) {
        return false;
      }
      const [user] = await db.select({ id: userTable.id }).from(userTable).where(eq(userTable.id, userId)).limit(1);
      return user !== undefined;
    },
    async listSubmissions(input) {
      const condition = and(
        input.state ? eq(feedbackSubmissionTable.state, input.state) : undefined,
        input.source ? eq(feedbackSubmissionTable.source, input.source) : undefined,
      );
      const [entries, [total]] = await Promise.all([
        db.select().from(feedbackSubmissionTable).where(condition)
          .orderBy(desc(feedbackSubmissionTable.createdAt), desc(feedbackSubmissionTable.id))
          .limit(input.pageSize).offset((input.page - 1) * input.pageSize),
        db.select({ count: count() }).from(feedbackSubmissionTable).where(condition),
      ]);
      return { entries, totalCount: total?.count ?? 0 };
    },
    async setHandling({ feedbackId, revision, previousState, state, actorUserId, now }) {
      const updated = await db.update(feedbackSubmissionTable).set({
        state, revision: revision + 1, updatedAt: now,
        handledAt: state === "handled" ? now : null,
        handledByUserId: state === "handled" ? actorUserId : null,
      }).where(and(
        eq(feedbackSubmissionTable.id, feedbackId),
        eq(feedbackSubmissionTable.revision, revision),
        eq(feedbackSubmissionTable.state, previousState),
      )).returning({ id: feedbackSubmissionTable.id });
      return updated.length > 0;
    },
    async findContactByKey({ requestKey }) {
      const [contact] = await db.select().from(feedbackContactTable).where(eq(feedbackContactTable.requestKey, requestKey)).limit(1);
      return contact;
    },
    async insertContact({ requestKey, feedbackId, actorUserId, target, now }) {
      await db.insert(feedbackContactTable).values({
        requestKey, feedbackId, actorUserId, channel: target.channel,
        recipientEmail: target.channel === "email" ? target.address : null,
        recipientUserId: target.channel === "notification" ? target.userId : null,
        acceptanceState: "unconfirmed", createdAt: now, updatedAt: now,
      }).onConflictDoNothing({ target: feedbackContactTable.requestKey });
    },
    async listContacts({ feedbackId, page, pageSize }) {
      const condition = eq(feedbackContactTable.feedbackId, feedbackId);
      const [entries, [total]] = await Promise.all([
        db.select().from(feedbackContactTable).where(condition)
          .orderBy(desc(feedbackContactTable.createdAt), desc(feedbackContactTable.id)).limit(pageSize).offset((page - 1) * pageSize),
        db.select({ count: count() }).from(feedbackContactTable).where(condition),
      ]);
      return { entries, totalCount: total?.count ?? 0 };
    },
    async linkContactTarget({ contactId, targetId, now }) {
      const [updated] = await db.update(feedbackContactTable).set({
        acceptanceState: "accepted", targetId, lastErrorCode: null, updatedAt: now,
      }).where(and(eq(feedbackContactTable.id, contactId), isNull(feedbackContactTable.targetId))).returning();
      return updated;
    },
    async recordContactFailure({ contactId, state, code, now }) {
      await db.update(feedbackContactTable).set({
        acceptanceState: state, lastErrorCode: code, updatedAt: now,
      }).where(and(eq(feedbackContactTable.id, contactId), isNull(feedbackContactTable.targetId)));
    },
  };
}
