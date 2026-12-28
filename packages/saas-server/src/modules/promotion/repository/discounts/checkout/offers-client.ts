/** @aiPurpose Read active campaign terms and checkout actor facts for Promotion offer selection. */
import "server-only";
import { and, eq } from "drizzle-orm";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { promotionCampaignRevisionTable as revisions, promotionCampaignTable as campaigns } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { CheckoutDatabase } from "./client";
import type { CheckoutOfferRepo } from "./contracts";

export function createD1CheckoutOfferRepo({ db }: { db: CheckoutDatabase }): CheckoutOfferRepo {
  return {
    async listActiveCampaigns({ campaignId, limit }) {
      const rows = await db.select({ state: campaigns.state, campaignId: campaigns.campaignId, revision: revisions.revision,
        terms: revisions.terms, publishedAt: revisions.publishedAt })
        .from(campaigns).innerJoin(revisions, and(eq(campaigns.campaignId, revisions.campaignId), eq(campaigns.activeRevision, revisions.revision)))
        .where(and(eq(campaigns.state, "active"), campaignId ? eq(campaigns.campaignId, campaignId) : undefined)).limit(limit);
      return rows.map((row) => ({ ...row, state: "active" as const }));
    },
    async readActor({ actorId }) {
      const [[user], [workspace]] = await Promise.all([
        db.select({ verified: userTable.emailVerified, bannedAt: userTable.bannedAt, createdAt: userTable.createdAt }).from(userTable).where(eq(userTable.id, actorId)).limit(1),
        db.select({ id: teamTable.id }).from(teamTable).where(eq(teamTable.personalOwnerId, actorId)).limit(1),
      ]);
      return user ? { verified: Boolean(user.verified), bannedAt: user.bannedAt, createdAt: user.createdAt, workspaceId: workspace?.id ?? null } : null;
    },
  };
}
