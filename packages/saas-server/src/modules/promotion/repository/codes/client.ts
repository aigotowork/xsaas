/** @aiPurpose Persist bounded code batches and route trusted redemptions through atomic core admission. */
import "server-only";

import { and, desc, eq, isNull, lt, or } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { promotionCampaignRevisionTable as revisions, promotionCampaignTable as campaigns, promotionCodeBatchTable as batches, promotionCodeTable as codes } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { promotionCursor, promotionPage } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import type { PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { createPromotionCodeBatchSchema, disablePromotionCodeBatchSchema, disablePromotionCodeSchema, getPromotionCodeBatchSchema, getPromotionCodeSchema, listPromotionCodeBatchesSchema, listPromotionCodesSchema } from "@xsaas/saas-server/modules/promotion/schemas/code.ts";
import type { PromotionCodesRepo } from "./contracts";
const batchColumns = {
  batchId: batches.batchId, campaignId: batches.campaignId, ruleKey: batches.ruleKey, label: batches.label,
  count: batches.count, maximumClaims: batches.maximumClaims, disabledAt: batches.disabledAt, createdAt: batches.createdAt,
};


export function createD1PromotionCodesRepo({ database, now: clock }: { database: D1DatabaseSession; now: () => number }): PromotionCodesRepo {
  const client = drizzle(database);
  return {
    async findIssuance({ actorUserId, command }) {
      const [batch] = await client.select(batchColumns).from(batches).where(and(eq(batches.issuanceActorUserId, actorUserId), eq(batches.issuanceRequestKey, command.requestKey))).limit(1);
      if (!batch) {
        return null;
      }
      if (!createPromotionCodeBatchSchema.shape.count.safeParse(batch.count).success) {
        return { batch, codes: [] };
      }
      const issued = await client.select().from(codes).where(eq(codes.batchId, batch.batchId)).orderBy(desc(codes.codeId)).limit(batch.count + 1);
      return { batch, codes: issued };
    },
    async getReleased({ campaignId }) {
      const [released] = await client.select({ terms: revisions.terms, revision: revisions.revision, publishedAt: revisions.publishedAt })
        .from(revisions).innerJoin(campaigns, and(eq(campaigns.campaignId, revisions.campaignId), eq(campaigns.activeRevision, revisions.revision)))
        .where(eq(campaigns.campaignId, campaignId)).limit(1);
      return released ? { ...released.terms, campaignId, revision: released.revision, publishedAt: released.publishedAt } : null;
    },
    async issueAtomically({ actorUserId, requestKey, batch, codes: generated }) {
      await client.batch([client.insert(batches).values({ ...batch, issuanceActorUserId: actorUserId, issuanceRequestKey: requestKey }),
        ...generated.map((code) => client.insert(codes).values(code))]);
    },
    async findCode({ code }) {
      const [row] = await client.select().from(codes).where(eq(codes.code, code)).limit(1);
      return row ?? null;
    },
    async getBatch(input) {
      const { batchId } = getPromotionCodeBatchSchema.parse(input);
      const [batch] = await client.select(batchColumns).from(batches).where(eq(batches.batchId, batchId)).limit(1);
      return batch ?? null;
    },

    async getCode(input) {
      const { codeId } = getPromotionCodeSchema.parse(input);
      const [code] = await client.select().from(codes).where(eq(codes.codeId, codeId)).limit(1);
      return code ?? null;
    },

    async listBatches(input) {
      const { campaignId, page, issuance } = listPromotionCodeBatchesSchema.parse(input);
      const { limit: pageLimit, before: after } = promotionPage(page);
      const limit = issuance ? 1 : pageLimit;
      const rows = await client.select(batchColumns).from(batches).where(and(
        campaignId ? eq(batches.campaignId, campaignId) : undefined,
        issuance ? and(eq(batches.issuanceActorUserId, issuance.actorUserId), eq(batches.issuanceRequestKey, issuance.requestKey)) : undefined,
        after ? or(lt(batches.createdAt, after.createdAt), and(eq(batches.createdAt, after.createdAt), lt(batches.batchId, after.id))) : undefined,
      )).orderBy(desc(batches.createdAt), desc(batches.batchId)).limit(issuance ? 1 : limit + 1);
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      return { items, nextCursor: rows.length > limit && last ? promotionCursor({ createdAt: last.createdAt, id: last.batchId }) : null };
    },

    async listCodes(input) {
      const { campaignId, batchId, page } = listPromotionCodesSchema.parse(input);
      const { limit, before: after } = promotionPage(page);
      const rows = await client.select().from(codes).where(and(
        campaignId ? eq(codes.campaignId, campaignId) : undefined, batchId ? eq(codes.batchId, batchId) : undefined,
        after ? or(lt(codes.createdAt, after.createdAt), and(eq(codes.createdAt, after.createdAt), lt(codes.codeId, after.id))) : undefined,
      )).orderBy(desc(codes.createdAt), desc(codes.codeId)).limit(limit + 1);
      const items = rows.slice(0, limit);
      const last = items.at(-1);
      return { items, nextCursor: rows.length > limit && last ? promotionCursor({ createdAt: last.createdAt, id: last.codeId }) : null };
    },

    async disableBatch(input) {
      const parsed = disablePromotionCodeBatchSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { batchId, now = clock() } = parsed.data;
      const [updated] = await client.update(batches).set({ disabledAt: now }).where(and(eq(batches.batchId, batchId), isNull(batches.disabledAt))).returning(batchColumns);
      if (updated) {
        return { ok: true, value: updated };
      }
      const [batch] = await client.select(batchColumns).from(batches).where(eq(batches.batchId, batchId)).limit(1);
      return batch ? { ok: true, value: batch } : notFound();
    },

    async disableCode(input) {
      const parsed = disablePromotionCodeSchema.safeParse(input);
      if (!parsed.success) {
        return invalidInput();
      }
      const { codeId, now = clock() } = parsed.data;
      const [updated] = await client.update(codes).set({ disabledAt: now }).where(and(eq(codes.codeId, codeId), isNull(codes.disabledAt))).returning();
      if (updated) {
        return { ok: true, value: updated };
      }
      const [code] = await client.select().from(codes).where(eq(codes.codeId, codeId)).limit(1);
      return code ? { ok: true, value: code } : notFound();
    },

  };
}
function invalidInput(): PromotionResult<never> {
  return { ok: false, error: { code: "invalid_input" } };
}

function notFound(): PromotionResult<never> {
  return { ok: false, error: { code: "not_found" } };
}
