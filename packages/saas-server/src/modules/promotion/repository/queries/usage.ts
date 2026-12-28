/** @aiPurpose Share the authoritative claim and checkout admission count population. */
import "server-only";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "@xsaas/saas-server/modules/promotion/queries/usage.ts";

/** @aiPurpose Read the same cross-domain population in preview and conditional INSERT guards. @aiUsage Pass bounded campaign IDs; each admitted discount occupies one count and zero reward budget, while no-offer receipts occupy none. */
export function promotionUsageQuery({ campaignIds, actorUserId, periodKey, admissionKey }: {
  campaignIds: readonly string[];
  actorUserId: string;
  periodKey: string;
  admissionKey?: string;
}): { query: string; values: (string | number | null)[] } {
  return {
    query: `WITH scopes AS (SELECT value AS "campaignId" FROM json_each(?)),
      facts AS (
        SELECT "campaignId","actorUserId","periodKey","budgetUnits","admissionKey" FROM promotion_claim
          WHERE "campaignId" IN (SELECT "campaignId" FROM scopes)
        UNION ALL
        SELECT json_extract(snapshot,'$.campaignId'),json_extract(snapshot,'$.actorId'),
          COALESCE(json_extract(snapshot,'$.periodKey'),?),0,NULL FROM promotion_checkout_admission
          WHERE snapshot IS NOT NULL AND json_extract(snapshot,'$.campaignId') IN (SELECT "campaignId" FROM scopes)
      )
      SELECT scopes."campaignId",COUNT(facts."campaignId") AS "campaignClaims",
        COALESCE(SUM(facts."actorUserId" = ?),0) AS "userClaims",
        COALESCE(SUM(facts."actorUserId" = ? AND facts."periodKey" = ?),0) AS "userPeriodClaims",
        COALESCE(SUM(facts."budgetUnits"),0) AS "budgetUnits",
        COALESCE(MAX(facts."admissionKey" = ?),0) AS "alreadyClaimed"
      FROM scopes LEFT JOIN facts ON facts."campaignId" = scopes."campaignId" GROUP BY scopes."campaignId"`,
    values: [JSON.stringify([...new Set(campaignIds)]), PROMOTION_CHECKOUT_PERIOD_KEY, actorUserId, actorUserId, periodKey, admissionKey ?? null],
  };
}
