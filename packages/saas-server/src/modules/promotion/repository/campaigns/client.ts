/** @aiPurpose Persist campaign drafts and immutable releases with optimistic D1 admission guards. */
import "server-only";
import { and, desc, eq, gt, inArray, lt, lte, or, sql } from "drizzle-orm";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { promotionCampaignRevisionTable as revisions, promotionCampaignTable as campaigns } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { getPromotionCampaignRevisionSchema, getPromotionCampaignSchema, listPublishedPromotionCampaignsSchema, promotionCampaignCursorSchema, promotionCampaignPageSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import type { CampaignRuleIdentity } from "@xsaas/saas-server/modules/promotion/campaigns/policy.ts";
import type { CampaignRevision, PromotionPageInput } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { PromotionCampaignRepo } from "./contracts";
const DEFAULT_PAGE_LIMIT = 50;

export function createD1PromotionCampaignRepo({ db, now: clock }: { db: ReturnType<typeof getDB>; now: () => number }): PromotionCampaignRepo {
  return {
    async createDraft({ terms, now }) {
      const [campaign] = await db.insert(campaigns).values({
        state: "draft", draft: terms, draftVersion: 1, activeRevision: null, createdAt: now, updatedAt: now,
      }).returning();
      return campaign;
    },
    async updateDraft({ campaignId, expectedVersion, terms, now }) {
      const [updated] = await db.update(campaigns).set({
        draft: terms, draftVersion: expectedVersion + 1, updatedAt: now,
      }).where(and(eq(campaigns.campaignId, campaignId), eq(campaigns.draftVersion, expectedVersion))).returning();
      return updated ?? null;
    },
    async releasedIdentities({ campaignId, keys }) {
      const released = await db.selectDistinct({
        key: sql<string>`json_extract(rule.value, '$.key')`,
        kind: sql<CampaignRuleIdentity["kind"]>`json_extract(rule.value, '$.kind')`,
        checkInKind: sql<string | null>`json_extract(rule.value, '$.checkIn.kind')`,
        timeZone: sql<string | null>`json_extract(rule.value, '$.checkIn.timeZone')`,
        intervalSeconds: sql<number | null>`json_extract(rule.value, '$.checkIn.intervalSeconds')`,
      }).from(revisions).innerJoin(sql`json_each(${revisions.terms}, '$.rules') as rule`, sql`true`)
        .where(and(eq(revisions.campaignId, campaignId), inArray(sql`json_extract(rule.value, '$.key')`, keys)));
      return released;
    },
    async publish({ campaignId, expectedVersion, revision, terms, now }) {
      const store = db;
      const update = store.update(campaigns).set({
        activeRevision: revision, draftVersion: expectedVersion + 1, updatedAt: now,
      }).where(and(eq(campaigns.campaignId, campaignId), eq(campaigns.draftVersion, expectedVersion))).toSQL();
      const insert = store.insert(revisions).values({ campaignId, revision, terms: terms, publishedAt: now }).toSQL();
      const valuesStart = insert.sql.lastIndexOf(" values (");
      if (valuesStart < 0) {
        throw new Error("promotion_invalid_insert_query");
      }
      // Keep Drizzle's runtime defaults and JSON bindings; a stale CAS must not insert a release.
      const guardedInsert = `${insert.sql.slice(0, valuesStart)} select ${insert.sql.slice(valuesStart + " values (".length, -1)} where changes() = 1`;
      const [updated] = await store.$client.batch([
        store.$client.prepare(update.sql).bind(...update.params),
        store.$client.prepare(guardedInsert).bind(...insert.params),
      ]);
      return updated.meta.changes === 1;
    },
    async setState({ campaignId, expectedVersion, state, now }) {
      const [updated] = await db.update(campaigns).set({
        state, draftVersion: expectedVersion + 1, updatedAt: now,
      }).where(and(eq(campaigns.campaignId, campaignId), eq(campaigns.draftVersion, expectedVersion))).returning();
      return updated ?? null;
    },
    async get(input) {
      const { campaignId } = getPromotionCampaignSchema.parse(input);
      const [row] = await db.select().from(campaigns).where(eq(campaigns.campaignId, campaignId)).limit(1);
      return row ?? null;
    },

    async getRevision(input) {
      const { campaignId, revision } = getPromotionCampaignRevisionSchema.parse(input);
      const [row] = revision === undefined
        ? await db.select({
          campaignId: revisions.campaignId, revision: revisions.revision, terms: revisions.terms, publishedAt: revisions.publishedAt,
        }).from(revisions).innerJoin(campaigns, and(
          eq(campaigns.campaignId, revisions.campaignId), eq(campaigns.activeRevision, revisions.revision),
        )).where(eq(revisions.campaignId, campaignId)).limit(1)
        : await db.select().from(revisions)
          .where(and(eq(revisions.campaignId, campaignId), eq(revisions.revision, revision))).limit(1);
      return row ? toRevision(row) : null;
    },

    async list({ page }) {
      const { limit, condition, order } = campaignPagination(page);
      const rows = await db.select().from(campaigns).where(condition).orderBy(...order).limit(limit + 1);
      return { items: rows.slice(0, limit), nextCursor: nextCampaignCursor({ rows, limit }) };
    },

    async listPublished(input) {
      const { kind, page, now = clock() } = listPublishedPromotionCampaignsSchema.parse(input);
      const { limit, condition, order } = campaignPagination(page);
      const rows = await db.select({
        campaignId: revisions.campaignId, revision: revisions.revision, terms: revisions.terms,
        publishedAt: revisions.publishedAt, createdAt: campaigns.createdAt,
      }).from(revisions).innerJoin(campaigns, and(
        eq(campaigns.campaignId, revisions.campaignId), eq(campaigns.activeRevision, revisions.revision),
      )).where(and(
        eq(campaigns.state, "active"),
        lte(sql<number>`json_extract(${revisions.terms}, '$.startsAt')`, now),
        gt(sql<number>`json_extract(${revisions.terms}, '$.endsAt')`, now),
        kind ? sql`exists (select 1 from json_each(${revisions.terms}, '$.rules') as published_rule where json_extract(published_rule.value, '$.kind') = ${kind})` : undefined,
        condition,
      )).orderBy(...order).limit(limit + 1);
      return { items: rows.slice(0, limit).map(toRevision), nextCursor: nextCampaignCursor({ rows, limit }) };
    },
  };
}

function toRevision(row: Pick<typeof revisions.$inferSelect, "campaignId" | "revision" | "terms" | "publishedAt">): CampaignRevision {
  return { ...row.terms, campaignId: row.campaignId, revision: row.revision, publishedAt: row.publishedAt };
}

function campaignPagination(page?: PromotionPageInput) {
  const { limit = DEFAULT_PAGE_LIMIT, cursor } = promotionCampaignPageSchema.parse(page ?? {});
  const after = cursor ? promotionCampaignCursorSchema.parse(JSON.parse(cursor)) : null;
  return {
    limit,
    condition: after ? or(
      lt(campaigns.createdAt, after.createdAt),
      and(eq(campaigns.createdAt, after.createdAt), lt(campaigns.campaignId, after.campaignId)),
    ) : undefined,
    order: [desc(campaigns.createdAt), desc(campaigns.campaignId)],
  };
}

function nextCampaignCursor({ rows, limit }: { rows: Array<{ createdAt: number; campaignId: string }>; limit: number }): string | null {
  const last = rows.at(limit - 1);
  return rows.length > limit && last ? JSON.stringify({ createdAt: last.createdAt, campaignId: last.campaignId }) : null;
}
