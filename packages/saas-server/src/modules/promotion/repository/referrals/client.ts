/** @aiPurpose D1 adapter for live personal referral ownership and durable attribution queries. */
import "server-only";
import type { PromotionActor, PromotionFailure } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { ReferralListItem } from "@xsaas/saas-server/modules/promotion/referrals/contracts.ts";
import type { PromotionReferralsRepo, StoredReferralCode } from "./contracts";
import { promotionCursor, promotionPage } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import { maskReferralName } from "@xsaas/saas-server/modules/promotion/referrals/rules.ts";
// Alias c belongs to the referral-code table in every consumer of this predicate.
export const LIVE_REFERRAL_CODE_PREDICATE = `c."revokedAt" IS NULL
  AND EXISTS (SELECT 1 FROM user u WHERE u.id = c."userId" AND u."emailVerified" = 1 AND u."bannedAt" IS NULL)
  AND EXISTS (SELECT 1 FROM team t WHERE t.id = c."workspaceId" AND t."personalOwnerId" = c."userId")`;


export function createD1PromotionReferralsRepo({ database }: { database: D1DatabaseSession }): PromotionReferralsRepo {
  const d1 = database;
  return {
    actorFailure,
    async allocateCode({ actor, referralCodeId, code, now }) {
      await d1.prepare(`INSERT INTO promotion_referral_code ("referralCodeId", "userId", "workspaceId", code, "createdAt", "revokedAt")
        SELECT ?, u.id, t.id, ?, ?, NULL FROM user u JOIN team t ON t."personalOwnerId" = u.id
        WHERE u.id = ? AND u."emailVerified" = 1 AND u."bannedAt" IS NULL AND t.id = ?
        ON CONFLICT DO NOTHING`).bind(referralCodeId, code, now, actor.userId, actor.personalWorkspaceId).run();
    },
    readCode: ({ userId }) => d1.prepare('SELECT code, "createdAt", "workspaceId", "revokedAt" FROM promotion_referral_code WHERE "userId" = ?').bind(userId).first<StoredReferralCode>(),
    async counts({ userId }) {
      const counts = await d1.prepare(`SELECT COUNT(*) AS registered,
        COALESCE(SUM(CASE WHEN "verifiedAt" IS NOT NULL THEN 1 ELSE 0 END), 0) AS verified
        FROM promotion_registration WHERE "referrerUserId" = ?`).bind(userId).first<{ registered: number; verified: number }>();
      return counts ?? { registered: 0, verified: 0 };
    },
    async list({ actor, page }) {
      const { limit, before } = promotionPage(page);
      const records = await d1.prepare(`SELECT r."registrationId", u."firstName", r."registeredAt", r."verifiedAt"
        FROM promotion_registration r LEFT JOIN user u ON u.id = r."userId"
        WHERE r."referrerUserId" = ? ${before ? `AND (r."registeredAt" < ? OR (r."registeredAt" = ? AND r."registrationId" < ?))` : ""}
        ORDER BY r."registeredAt" DESC, r."registrationId" DESC LIMIT ?`)
        .bind(actor.userId, ...(before ? [before.createdAt, before.createdAt, before.id] : []), limit + 1).all<ReferralRow>();
      const rows = records.results.slice(0, limit);
      const last = rows.at(-1);
      const items: ReferralListItem[] = rows.map((row) => ({
        referralId: row.registrationId,
        displayName: maskReferralName(row.firstName),
        registeredAt: row.registeredAt,
        verifiedAt: row.verifiedAt,
      }));
      return { items, nextCursor: records.results.length > limit && last ? promotionCursor({ createdAt: last.registeredAt, id: last.registrationId }) : null };
    },
    async isLiveCode({ code }) {
      return !!await d1.prepare(`SELECT 1 FROM promotion_referral_code c WHERE c.code = ? AND ${LIVE_REFERRAL_CODE_PREDICATE}`).bind(code).first();
    },
  };
  async function actorFailure(actor: PromotionActor): Promise<PromotionFailure | null> {
    if (actor.suspended) {
      return { code: "suspended" };
    }
    if (!actor.verified) {
      return { code: "unverified" };
    }
    const row = await d1.prepare(`SELECT u."emailVerified", u."bannedAt", t.id AS "workspaceId"
      FROM user u LEFT JOIN team t ON t."personalOwnerId" = u.id WHERE u.id = ?`).bind(actor.userId)
      .first<{ emailVerified: number | null; bannedAt: number | null; workspaceId: string | null }>();
    if (!row) {
      return { code: "not_found" };
    }
    if (row.bannedAt !== null) {
      return { code: "suspended" };
    }
    if (row.emailVerified !== 1) {
      return { code: "unverified" };
    }
    return row.workspaceId === actor.personalWorkspaceId ? null : { code: "target_mismatch" };
  }

}
interface ReferralRow { registrationId: string; firstName: string | null; registeredAt: number; verifiedAt: number | null }
