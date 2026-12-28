/** @aiPurpose Persist reward decisions and fence late Billing attempt responses with the original attempt count. */
import "server-only";
import { and, asc, desc, eq, inArray, isNull, lt, lte, notInArray, or, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionRewardTable as rewards } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { canonical } from "@xsaas/saas-server/modules/billing/ledger/values.ts";
import { promotionCursor, promotionPage } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import type { PromotionRewardsRepo } from "./contracts";
import { PERMANENT_HOLD_ERRORS } from "@xsaas/saas-server/modules/promotion/rewards/attempts.ts";
export function createD1PromotionRewardsRepo({ database }: { database: D1DatabaseSession }): PromotionRewardsRepo {
  const db = drizzle(database);
  const sourceNotHeld = or(isNull(rewards.lastError), notInArray(rewards.lastError, PERMANENT_HOLD_ERRORS));
  return {
    async read({ rewardId }) {
      return await db.select().from(rewards).where(eq(rewards.rewardId, rewardId)).get() ?? null;
    },
    async readMine({ actor, rewardId }) {
      return await db.select().from(rewards).where(and(eq(rewards.rewardId, rewardId), eq(rewards.targetUserId, actor.userId), eq(rewards.workspaceId, actor.personalWorkspaceId))).get() ?? null;
    },
    async list(input) {
      const filter = canonical({ targetUserId: input.targetUserId ?? null, workspaceId: input.workspaceId ?? null, campaignId: input.campaignId ?? null });
      const { limit, before } = promotionPage({ ...input.page, cursor: readRewardCursor({ cursor: input.page?.cursor, filter }) });
      const rows = await db.select().from(rewards).where(and(
        input.targetUserId === undefined ? undefined : eq(rewards.targetUserId, input.targetUserId),
        input.workspaceId === undefined ? undefined : eq(rewards.workspaceId, input.workspaceId),
        input.campaignId === undefined ? undefined : eq(rewards.campaignId, input.campaignId),
        before ? or(lt(rewards.createdAt, before.createdAt), and(eq(rewards.createdAt, before.createdAt), lt(rewards.rewardId, before.id))) : undefined,
      )).orderBy(desc(rewards.createdAt), desc(rewards.rewardId)).limit(limit + 1);
      const last = rows[limit - 1];
      return { items: rows.slice(0, limit), nextCursor: rows.length > limit && last ? JSON.stringify({ filter, cursor: promotionCursor({ createdAt: last.createdAt, id: last.rewardId }) }) : null };
    },
    async recipientUnavailable({ rewardId, now, retryAt }) {
      await db.update(rewards).set({ status: "pending", lastError: "recipient_not_ready", nextAttemptAt: retryAt, updatedAt: now })
        .where(and(eq(rewards.rewardId, rewardId), inArray(rewards.status, ["pending", "processing", "blocked"]), sourceNotHeld));
    },
    async beginAttempt({ rewardId, now, retryAt }) {
      const [attempt] = await db.update(rewards).set({ status: "processing", attemptCount: sql`${rewards.attemptCount} + 1`, nextAttemptAt: retryAt, updatedAt: now })
        .where(and(eq(rewards.rewardId, rewardId), sourceNotHeld, or(inArray(rewards.status, ["pending", "blocked"]), and(eq(rewards.status, "processing"), lte(rewards.nextAttemptAt, now))))).returning({ attemptCount: rewards.attemptCount });
      return attempt ?? null;
    },
    async finishAttempt({ rewardId, attemptCount, status, fulfillmentIds, lastError, now, retryAt }) {
      await db.update(rewards).set({ status, ...(fulfillmentIds === undefined ? {} : { fulfillmentIds }), lastError, nextAttemptAt: retryAt, updatedAt: now })
        .where(and(eq(rewards.rewardId, rewardId), eq(rewards.status, "processing"), eq(rewards.attemptCount, attemptCount)));
    },
    async cancel({ rewardId, canceledAt, now, retryAt }) {
      await db.update(rewards).set({ status: "canceled", canceledAt, nextAttemptAt: retryAt, lastError: "cancellation_pending", updatedAt: now }).where(eq(rewards.rewardId, rewardId));
    },
    async recordRevocation({ rewardId, fulfillmentIds, requiresReview, now }) {
      await db.update(rewards).set({ fulfillmentIds, lastError: requiresReview ? "reversal_requires_review" : null, updatedAt: now }).where(eq(rewards.rewardId, rewardId));
    },
    async hold({ rewardId, now, retryAt }) {
      await db.update(rewards).set({ status: "blocked", lastError: "source_hold_pending", nextAttemptAt: retryAt, updatedAt: now })
        .where(and(eq(rewards.rewardId, rewardId), inArray(rewards.status, ["pending", "processing", "blocked", "succeeded"])));
    },
    async recordHold({ rewardId, fulfillmentIds, now }) {
      await db.update(rewards).set({ status: "blocked", fulfillmentIds, lastError: "source_held", updatedAt: now }).where(and(eq(rewards.rewardId, rewardId), eq(rewards.status, "blocked")));
    },
    async listDue({ now, limit }) {
      return db.select().from(rewards).where(and(lte(rewards.nextAttemptAt, now),
        or(and(lte(rewards.startsAt, now), inArray(rewards.status, ["pending", "processing"])),
          and(eq(rewards.status, "canceled"), eq(rewards.lastError, "cancellation_pending")),
          and(eq(rewards.status, "blocked"), eq(rewards.lastError, "source_hold_pending")))))
        .orderBy(asc(rewards.nextAttemptAt), asc(rewards.startsAt), asc(rewards.rewardId)).limit(limit);
    },
  };
}

function readRewardCursor({ cursor, filter }: { cursor?: string; filter: string }): string | undefined {
  if (!cursor) {
    return undefined;
  }
  let value: unknown;
  try {
    value = JSON.parse(cursor);
  } catch {
    throw new Error("promotion_invalid_cursor");
  }
  if (typeof value !== "object" || value === null || !("filter" in value) || value.filter !== filter
    || !("cursor" in value) || typeof value.cursor !== "string") {
    throw new Error("promotion_invalid_cursor");
  }
  return value.cursor;
}

