import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { drizzle } from "drizzle-orm/d1";
import { createD1DiscountResourcesRepo, createD1PromotionClaimsRepo, createD1PromotionCampaignRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
/** @aiPurpose Verify Shanghai midnight claims create independent Billing assets with exact, nonrenewable expiry. */
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { validateCampaignPackage } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { validateCampaignCheckout } from "@xsaas/saas-server/modules/promotion/campaigns/checkout.ts";
import { getCatalogRegistry, createCatalogRegistry, type CatalogDocument } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { env } from "cloudflare:workers";
import { eq, inArray } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { billingBucketTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionCampaignRevisionTable, promotionCampaignTable, promotionClaimTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { grantFromSource, holdFromSource, revokeFromSource, reverseFromSource } from "@xsaas/saas-server/modules/billing/fulfillment/index.ts";
import { createBillingLedger } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createPromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/campaigns/index.ts";
import { createPromotionCheckInsService } from "@xsaas/saas-server/modules/promotion/check-ins/service.ts";
import { createPromotionClaimsService } from "@xsaas/saas-server/modules/promotion/claims/service.ts";
import type { CampaignTerms, PromotionActor, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";

const DAY_MS = 86_400_000;
const FIRST = Date.parse("2026-11-01T15:59:59.999Z");
const MIDNIGHT = FIRST + 1;
const QUANTITY = 20;
const PACKAGE = { id: "engagement-check-in-credit-package", revision: 1 };
const WALLET = { id: "engagement-check-in-credit-wallet", revision: 1 };
const COMPONENTS = ["available", "held", "consumed", "expired", "reversed"] as const;

test("PB-CHECKIN-01: Shanghai midnight admits two assets; each expires at its own boundary and retries cannot revive either", async () => {
  const fixture = await checkInFixture();
  const first = accepted(await fixture.checkIns.claim(fixture.input));
  expect(first.claim.periodKey).toBe("day:2026-11-01");
  expect(await fixture.checkIns.getStatus(fixture.input)).toMatchObject({ ok: true, value: {
    eligible: false, nextEligibleAt: MIDNIGHT, currentClaim: { claim: { claimId: first.claim.claimId } },
  } });
  expect(accepted(await fixture.checkIns.claim(fixture.input))).toMatchObject({ replayed: true, claim: { claimId: first.claim.claimId } });
  expect(await fixture.rewards.fulfill({ rewardId: first.rewards[0].rewardId })).toMatchObject({ displayState: "credited" });

  fixture.setNow(MIDNIGHT);
  expect(await fixture.checkIns.getStatus(fixture.input)).toMatchObject({ ok: true, value: { eligible: true, currentClaim: null } });
  const second = accepted(await fixture.checkIns.claim(fixture.input));
  expect(second.claim.periodKey).toBe("day:2026-11-02");
  expect(second.claim.claimId).not.toBe(first.claim.claimId);
  expect(accepted(await fixture.checkIns.claim(fixture.input))).toMatchObject({ replayed: true, claim: { claimId: second.claim.claimId } });
  expect(await fixture.rewards.fulfill({ rewardId: second.rewards[0].rewardId })).toMatchObject({ displayState: "credited" });
  const rewardIds = [first.rewards[0].rewardId, second.rewards[0].rewardId];
  expect(new Set(rewardIds).size).toBe(2);
  const grants = await fixture.db.select().from(billingGrantTable).where(inArray(billingGrantTable.sourceId, rewardIds));
  const fulfillments = await fixture.db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds));
  expect(grants).toHaveLength(2);
  expect(new Set(grants.map((grant) => grant.grantId)).size).toBe(2);
  expect(new Set(grants.map((grant) => grant.sourceRecordId)).size).toBe(2);
  expect(fulfillments).toHaveLength(2);
  for (const receipt of [first, second]) {
    const grant = grants.find((item) => item.sourceId === receipt.rewards[0].rewardId);
    expect(grant).toMatchObject({ sourceKind: "promotion", workspaceId: fixture.target.workspaceId,
      amount: QUANTITY, startsAt: receipt.claim.createdAt, expiresAt: receipt.claim.createdAt + 2 * DAY_MS });
    expect(fulfillments.filter((item) => item.sourceId === receipt.rewards[0].rewardId)).toEqual([
      expect.objectContaining({ status: "succeeded", grantId: grant?.grantId }),
    ]);
  }
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(2 * QUANTITY);

  fixture.setNow(FIRST + 2 * DAY_MS - 1);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(2 * QUANTITY);
  fixture.setNow(FIRST + 2 * DAY_MS);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(QUANTITY);
  expect(await fixture.rewards.getMine({ actor: fixture.input.actor, rewardId: rewardIds[0] }))
    .toMatchObject({ status: "succeeded", displayState: "expired", assetExpiresAt: FIRST + 2 * DAY_MS });
  expect(await fixture.rewards.getMine({ actor: fixture.input.actor, rewardId: rewardIds[1] }))
    .toMatchObject({ displayState: "credited", assetExpiresAt: MIDNIGHT + 2 * DAY_MS });
  await fixture.rewards.retry({ rewardId: rewardIds[0] });
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(QUANTITY);

  fixture.setNow(MIDNIGHT + 2 * DAY_MS);
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(0);
  const charge = { kind: "credit" as const, definition: WALLET, unit: "credit", amount: 1 };
  expect(await fixture.ledger.consume({ target: fixture.target, actor: { kind: "system", id: "check-in-test" },
    requestKey: crypto.randomUUID(), reason: "expired-check-in", correlationId: fixture.input.campaignId,
    businessOperation: "check-in-expiry", meter: { id: "check-in-test", revision: 1 }, upperBound: 1, charges: [charge] }))
    .toEqual({ ok: false, code: "insufficient_balance" });
  for (const rewardId of rewardIds) {
    expect(await fixture.rewards.retry({ rewardId })).toMatchObject({ status: "succeeded", displayState: "expired" });
  }
  expect((await fixture.ledger.getBalanceSummary({ target: fixture.target }))[0].available).toBe(0);
  const repeatedGrants = await fixture.db.select().from(billingGrantTable).where(inArray(billingGrantTable.sourceId, rewardIds));
  expect(repeatedGrants).toHaveLength(2);
  expect(repeatedGrants).toEqual(expect.arrayContaining(grants));
  expect(await fixture.db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds))).toHaveLength(2);
  expect(await fixture.db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, fixture.input.campaignId))).toHaveLength(2);
  expect(await fixture.db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, fixture.input.campaignId))).toHaveLength(2);
  await assertAssetLedger({ fixture, grantIds: grants.map((grant) => grant.grantId) });
});

async function checkInFixture() {
  const db = getDB();
  const identity = crypto.randomUUID();
  const [user] = await db.insert(userTable).values({ email: identity + "@example.com", emailVerified: true, emailVerifiedAt: new Date(FIRST) }).returning();
  const [workspace] = await db.insert(teamTable).values({ name: "Check-in asset fixture", slug: identity, personalOwnerId: user.id }).returning();
  const actor: PromotionActor = { userId: user.id, personalWorkspaceId: workspace.id, verified: true, suspended: false };
  const terms: CampaignTerms = { name: "Shanghai day boundary", startsAt: FIRST - DAY_MS, endsAt: FIRST + 7 * DAY_MS,
    limits: { campaignClaims: 10, userClaims: 10, userPeriodClaims: 1, budgetUnits: 1000 },
    rules: [{ key: "daily", kind: "check_in", combinesWithReferral: false,
      conditions: { verifiedOnly: true, personalOnly: true }, checkIn: { kind: "calendar_day", timeZone: "Asia/Shanghai" },
      reward: { packageRef: PACKAGE, quantity: QUANTITY, budgetUnits: QUANTITY, delaySeconds: 0 } }] };
  const [campaign] = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms,
    draftVersion: 1, activeRevision: 1, createdAt: FIRST - DAY_MS, updatedAt: FIRST - DAY_MS }).returning();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1, terms, publishedAt: FIRST - DAY_MS });
  const document: CatalogDocument = { schemaVersion: 1, entitlements: [], products: [], meters: [], sales: [],
    wallets: [{ ...WALLET, kind: "credit_wallet", name: "Credits", scope: { kind: "workspace" },
      unit: { id: "credit", maximum: 1_000_000 }, consumption: "earliest_expiry_first" }],
    packages: [{ ...PACKAGE, kind: "package", name: "Check-in gift", effects: [{ id: "credit", kind: "credit_grant",
      wallet: WALLET, amount: 1, eligibility: "explicit_grant", schedule: { kind: "payment_once" }, expiry: { kind: "after_days", days: 2 } }] }] };
  let timestamp = FIRST;
  const registry = createCatalogRegistry(document);
  const runtime = () => createTestBillingRuntime({ database: env.D1_DB, registry, now: timestamp });
  const rewards = createApplicationPromotionRewards({ database: env.D1_DB, now: () => timestamp, billing: {
    grant: (input) => grantFromSource({ ...input, runtime: runtime() }),
    hold: (input) => holdFromSource({ ...input, runtime: runtime() }),
    revoke: (input) => revokeFromSource({ ...input, runtime: runtime() }),
    reverse: (input) => reverseFromSource({ ...input, runtime: runtime() }),
  } });
  const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => true, now: () => timestamp, newId: createRandomId });
  const checkIns = createPromotionCheckInsService({ campaigns: createPromotionCampaignsService({ repo: createD1PromotionCampaignRepo({ db: db, now: Date.now }), now: Date.now, validatePackage: ({ reward }) => validateCampaignPackage({ registry: getCatalogRegistry(), reward: reward }), validateCheckout: (input) => validateCampaignCheckout({ ...input, readResource: createD1DiscountResourcesRepo({ database: (db).$client }).get }) }), claims, now: () => timestamp });
  return { db, rewards, checkIns, input: { actor, campaignId: campaign.campaignId, ruleKey: "daily" },
    target: { workspaceId: workspace.id }, ledger: createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => timestamp }),
    setNow(now: number) { timestamp = now; } };
}

async function assertAssetLedger({ fixture, grantIds }: { fixture: Awaited<ReturnType<typeof checkInFixture>>; grantIds: string[] }) {
  const buckets = await fixture.db.select().from(billingBucketTable).where(inArray(billingBucketTable.grantId, grantIds));
  expect(buckets).toHaveLength(2);
  expect(new Set(buckets.map((bucket) => bucket.bucketId)).size).toBe(2);
  for (const bucket of buckets) {
    expect(bucket).toMatchObject({ held: 0, consumed: 0, reversed: 0 });
    expect([FIRST, MIDNIGHT]).toContain(bucket.startsAt);
    expect(bucket.expiresAt).toBe(bucket.startsAt + 2 * DAY_MS);
    expect(COMPONENTS.reduce((sum, key) => sum + bucket[key], 0)).toBe(QUANTITY);
    const entries = await fixture.db.select().from(billingLedgerTable).where(eq(billingLedgerTable.bucketId, bucket.bucketId));
    expect(entries.length).toBeGreaterThan(0);
    for (const key of COMPONENTS) {
      const delta = (key + "Delta") as "availableDelta" | "heldDelta" | "consumedDelta" | "expiredDelta" | "reversedDelta";
      expect(bucket[key]).toBe(entries.reduce((sum, entry) => sum + entry[delta], 0));
    }
  }
}

function accepted<Value>(result: PromotionResult<Value>): Value {
  if (!result.ok) {
    throw new Error("check_in_refused:" + result.error.code);
  }
  return result.value;
}
