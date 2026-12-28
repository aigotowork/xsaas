import "server-only";
import { and, eq, isNull, or } from "drizzle-orm";
import { promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { CheckoutAdmissionRepo } from "./contracts";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "@xsaas/saas-server/modules/promotion/queries/usage.ts";
import { promotionUsageQuery } from "../../queries/usage";
import type { PromotionUsage } from "@xsaas/saas-server/modules/promotion/contracts.ts";

export function createD1CheckoutAdmissionRepo({ db }: { db: CheckoutDatabase }): CheckoutAdmissionRepo {
  const store: CheckoutAdmissionRepo = {
    async usage({ campaignIds, actorId }) {
      if (!campaignIds.length) {
        return {};
      }
      const query = promotionUsageQuery({ campaignIds, actorUserId: actorId, periodKey: PROMOTION_CHECKOUT_PERIOD_KEY });
      const rows = await db.$client.prepare(query.query).bind(...query.values).all<PromotionUsage & { campaignId: string }>();
      return Object.fromEntries(rows.results.map((row) => [row.campaignId, row]));
    },
    async get({ scopeKey, requestKey }) {
      const [row] = await db.select().from(admissions).where(and(eq(admissions.scopeKey, scopeKey), eq(admissions.requestKey, requestKey))).limit(1);
      return row ?? null;
    },
    async insert({ admission }) {
      const statement = db.insert(admissions).values(admission).onConflictDoNothing().toSQL();
      const snapshot = admission.snapshot;
      if (snapshot) {
        const valuesStart = statement.sql.lastIndexOf(" values (");
        const conflictStart = statement.sql.indexOf(" on conflict", valuesStart);
        const values = statement.sql.slice(valuesStart + " values (".length, conflictStart - 1);
        const usage = promotionUsageQuery({ campaignIds: [snapshot.campaignId], actorUserId: snapshot.actorId, periodKey: PROMOTION_CHECKOUT_PERIOD_KEY });
        // One conditional INSERT serializes all local admissions; a lost provider response keeps its occupied place.
        const guard = ` where exists (select 1 from promotion_campaign c join promotion_campaign_revision r on r.campaignId = c.campaignId and r.revision = c.activeRevision
          where c.campaignId = ? and c.state = 'active' and c.activeRevision = ? and json_extract(r.terms, '$.startsAt') <= ? and json_extract(r.terms, '$.endsAt') > ?)
          and exists (select 1 from promotion_discount_resource where operationId = ? and providerObjectId = ? and revisionId = ? and desiredState = 'enabled' and status = 'ready')
          and exists (select 1 from promotion_discount_resource where kind = 'coupon' and providerObjectId = ? and accountId = ? and mode = ? and desiredState = 'enabled' and status = 'ready')
          and (select "campaignClaims" < ? and "userClaims" < ? and "userPeriodClaims" < ? from (${usage.query}))`;
        await db.$client.prepare(`${statement.sql.slice(0, valuesStart)} select ${values}${guard}${statement.sql.slice(conflictStart)}`).bind(
          ...statement.params, snapshot.campaignId, snapshot.campaignRevision, admission.createdAt, admission.createdAt,
          snapshot.resourceId, snapshot.promotionCodeId ?? snapshot.couponId,
          checkoutDiscountRevisionId({ campaignId: snapshot.campaignId, revision: snapshot.campaignRevision, ruleKey: snapshot.ruleKey }),
          snapshot.couponId, snapshot.accountId, snapshot.mode,
          snapshot.campaignClaimLimit, snapshot.userClaimLimit, snapshot.userPeriodClaimLimit ?? snapshot.userClaimLimit, ...usage.values,
        ).run();
      } else {
        await db.$client.prepare(statement.sql).bind(...statement.params).run();
      }
      return store.get({ scopeKey: admission.scopeKey, requestKey: admission.requestKey });
    },
    async link({ admissionId, providerObjectId }) {
      const linked = await db.update(admissions).set({ providerObjectId }).where(and(eq(admissions.admissionId, admissionId),
        or(isNull(admissions.providerObjectId), eq(admissions.providerObjectId, providerObjectId)))).returning({ id: admissions.admissionId });
      return linked.length === 1;
    },
  };
  return store;
}

export type CheckoutDatabase = Pick<ReturnType<typeof getDB>, "select" | "insert" | "update" | "$client">;
