/** @aiPurpose Real-D1 acceptance of the conditional checkout INSERT, mixed caps and immutable provider links. */
import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { promotionCampaignTable as campaigns, promotionCampaignRevisionTable as revisions, promotionClaimTable as claims, promotionDiscountResourceTable as resources, promotionCheckoutAdmissionTable as admissions } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { targetKey } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createD1CheckoutAdmissionRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { checkoutDiscountRevisionId, selectCheckoutDiscount } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { checkoutContext, checkoutOffer, NOW } from "@xsaas/saas-server/modules/promotion/discounts/checkout/tests/test-fixtures.ts";
import { PROMOTION_CHECKOUT_PERIOD_KEY } from "@xsaas/saas-server/modules/promotion/queries/usage.ts";

describe("checkout admission real D1 conditional writes", () => {
  test("racing last-place admissions persist one snapshot and same-key retries recover it", async () => {
    const f = await fixture();
    const results = await Promise.all(Array.from({ length: 5 }, (_, index) => f.store.insert({ admission: {
      ...f.admission, requestKey: `last-place-${index}`,
    } })));
    const winners = results.filter((result) => result !== null);
    expect(winners).toHaveLength(1);
    const winner = winners[0];
    expect(await f.store.insert({ admission: { ...f.admission, requestKey: winner.requestKey } })).toEqual(winner);
    expect(await f.db.select().from(admissions).where(eq(admissions.scopeKey, f.admission.scopeKey))).toHaveLength(1);
    expect((await f.store.usage({ campaignIds: [f.campaignId], actorId: f.context.actorId }))[f.campaignId])
      .toMatchObject({ campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 0 });
  });

  test("no-offer receipts occupy no slot while a committed Core claim consumes the same cap", async () => {
    const f = await fixture();
    expect(await f.store.insert({ admission: { ...f.admission, requestKey: "no-offer", snapshot: null } })).not.toBeNull();
    expect((await f.store.usage({ campaignIds: [f.campaignId], actorId: f.context.actorId }))[f.campaignId].campaignClaims).toBe(0);
    await f.db.insert(claims).values({ campaignId: f.campaignId, campaignRevision: 1, ruleKey: "previous-award",
      actorUserId: f.context.actorId, targetUserId: f.context.actorId, workspaceId: f.context.target.workspaceId,
      sourceKind: "verification", sourceId: crypto.randomUUID(), periodKey: PROMOTION_CHECKOUT_PERIOD_KEY,
      admissionKey: crypto.randomUUID(), requestKey: crypto.randomUUID(), parameters: "{}", budgetUnits: 1, createdAt: NOW });
    expect(await f.store.insert({ admission: f.admission })).toBeNull();
    const usage = (await f.store.usage({ campaignIds: [f.campaignId], actorId: f.context.actorId }))[f.campaignId];
    expect(usage).toMatchObject({ campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1 });
    expect(await f.db.select().from(admissions).where(eq(admissions.scopeKey, f.admission.scopeKey))).toHaveLength(1);
  });

  test.each(["campaign", "resource"])("a %s pause after selection rejects a new receipt but preserves earlier frozen recovery", async (subject) => {
    const f = await fixture({ campaignClaims: 2 });
    const original = await f.store.insert({ admission: f.admission });
    expect(original).not.toBeNull();
    if (subject === "campaign") {
      await f.db.update(campaigns).set({ state: "paused" }).where(eq(campaigns.campaignId, f.campaignId));
    } else {
      await f.db.update(resources).set({ desiredState: "disabled" }).where(eq(resources.operationId, f.resourceId));
    }
    expect(await f.store.insert({ admission: { ...f.admission, requestKey: "after-pause" } })).toBeNull();
    expect(await f.store.get({ scopeKey: f.admission.scopeKey, requestKey: f.admission.requestKey })).toEqual(original);
    expect(await f.store.link({ admissionId: original!.admissionId, providerObjectId: "cs_original" })).toBe(true);
    expect(await f.store.link({ admissionId: original!.admissionId, providerObjectId: "cs_other" })).toBe(false);
    expect(await f.store.get({ scopeKey: f.admission.scopeKey, requestKey: f.admission.requestKey })).toMatchObject({
      checkoutContext: f.context, snapshot: f.admission.snapshot, providerObjectId: "cs_original",
    });
    const associations = await f.db.select().from(admissions).where(and(eq(admissions.scopeKey, f.admission.scopeKey), eq(admissions.providerObjectId, "cs_original")));
    expect(associations).toHaveLength(1);
  });
});

async function fixture({ campaignClaims = 1 }: { campaignClaims?: number } = {}) {
  const db = getDB();
  const offer = checkoutOffer();
  const campaignId = crypto.randomUUID();
  const resourceId = crypto.randomUUID();
  const actorId = crypto.randomUUID();
  const workspaceId = crypto.randomUUID();
  const base = checkoutContext();
  const context = { ...base, actorId, target: { workspaceId }, actor: { ...base.actor!, userId: actorId, personalWorkspaceId: workspaceId } };
  offer.campaign.campaignId = campaignId;
  offer.campaign.limits.campaignClaims = campaignClaims;
  offer.resource.operationId = resourceId;
  offer.resource.requestKey = resourceId;
  offer.resource.providerObjectId = `coupon_${resourceId}`;
  offer.resource.revisionId = checkoutDiscountRevisionId({ campaignId, revision: 1, ruleKey: offer.rule.key });
  offer.resource.providerSnapshot = { ...offer.resource.providerSnapshot!, objectId: offer.resource.providerObjectId,
    operationId: resourceId, revisionId: offer.resource.revisionId };
  offer.rule.checkoutDiscount!.resourceOperationId = resourceId;
  const { campaignId: __campaignId, revision: __revision, publishedAt: __publishedAt, ...terms } = offer.campaign;
  await db.insert(campaigns).values({ campaignId, state: "active", draft: terms, draftVersion: 1, activeRevision: 1, createdAt: NOW, updatedAt: NOW });
  await db.insert(revisions).values({ campaignId, revision: 1, terms, publishedAt: NOW });
  await db.insert(resources).values(offer.resource);
  const quote = selectCheckoutDiscount({ context, offers: [offer], now: NOW });
  if (!quote.ok || !quote.snapshot) {
    throw new Error("checkout_fixture_quote_failed");
  }
  return { db, campaignId, resourceId, context, store: createD1CheckoutAdmissionRepo({ db }), admission: {
    scopeKey: targetKey(context.target), requestKey: "checkout-original", requestPayload: JSON.stringify(context),
    checkoutContext: context, snapshot: quote.snapshot, providerObjectId: null, createdAt: NOW,
  } };
}
