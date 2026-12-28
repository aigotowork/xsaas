/// <reference types="@cloudflare/vitest-plugin/types" />
import { createBillingLedgerRepo } from "@xsaas/saas-server/modules/billing/repository/index.ts";
import { drizzle } from "drizzle-orm/d1";
/** @aiPurpose Run documented multi-promotion examples through generated clients, registered APIs and real D1/Billing. */
import { createTestBillingRuntime } from "@xsaas/app/tests/fixtures/billing-runtime.ts";
import { createD1PromotionAccountRepo, createD1OnboardingRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createApplicationPromotionClaims } from "@xsaas/saas-server/composition/promotion/index.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";
import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { and, eq, inArray } from "drizzle-orm";
import { expect, test, vi } from "vitest";

vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()),
  isBillingEnabled: () => false,
}));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/app/config/server.ts")>();
  return {
    ...original,
    getServerConfig: () => {
      const config = original.getServerConfig();
      return { ...config, switches: { ...config.switches, promotionAdmissions: true } };
    },
  };
});

import * as customerSdk from "@xsaas/app/clients/sdk/src/index.ts";
import * as staffSdk from "@xsaas/app/clients/admin-sdk/src/index.ts";
import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { billingAllocationTable, billingBucketTable, billingEventTable, billingFulfillmentTable, billingGrantTable, billingLedgerTable, billingSourceTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import { promotionClaimTable, promotionEnrollmentTable, promotionRegistrationTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { getCatalogRegistry, type BillingTarget } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { createBillingLedger, targetKey, type BalanceCharge } from "@xsaas/saas-server/modules/billing/ledger/index.ts";
import { createBillingAdapters } from "@xsaas/saas-server/modules/billing/index.ts";
import { createBillingAccess } from "@xsaas/saas-server/composition/billing/access.ts";
import { createBillingUsage } from "@xsaas/saas-server/modules/billing/access/usage.ts";
import { sameRef } from "@xsaas/saas-server/modules/billing/commerce/bindings.ts";
import { getSummary } from "@xsaas/saas-server/modules/billing/entitlements/service.ts";
import { createPromotionOnboardingService } from "@xsaas/saas-server/modules/promotion/onboarding/service.ts";
import { createRegistrationAccount } from "./helpers/promotion-auth";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const { api: adminApiApp } = createAdminApplication();
const { api: apiApp } = createPublicApplication();

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const db = getDB();
const creditRecipe = findCreditRecipe();
const welcomeUsageRecipe = findWelcomeUsageRecipe();

// The Catalog is the example's configuration input. Forks may intentionally remove all gift packages.
test.skipIf(!creditRecipe)("PB-COMBINED-02: check-in and redemption share a campaign, grant once, consume and expire with matching ledger", async () => {
  if (!creditRecipe) {
    return;
  }
  const staff = await identity({ role: "admin", scopes: ["admin:read", "admin:write"] });
  const customer = await identity({ scopes: ["promotion:read", "promotion:write", "billing:read"] });
  const now = Date.now();
  const terms: CampaignTerms = {
    name: "Combined check-in and redemption example",
    startsAt: now - HOUR_MS,
    endsAt: now + DAY_MS,
    limits: { campaignClaims: 2, userClaims: 2, userPeriodClaims: 1, budgetUnits: 3 },
    rules: [
      { key: "code", kind: "redeem_package", combinesWithReferral: true,
        conditions: { verifiedOnly: true, personalOnly: true, registeredAfter: now - HOUR_MS, registeredBefore: now + HOUR_MS },
        reward: { packageRef: creditRecipe.packageRef, quantity: 2, budgetUnits: 2, delaySeconds: 0, validitySeconds: 3600 } },
      { key: "visit", kind: "check_in", combinesWithReferral: true,
        conditions: { verifiedOnly: true, personalOnly: true, registeredAfter: now - HOUR_MS, registeredBefore: now + HOUR_MS },
        checkIn: { kind: "calendar_day", timeZone: "UTC" },
        reward: { packageRef: creditRecipe.packageRef, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 7200 } },
    ],
  };
  const campaign = await publish({ client: staff.admin, terms });
  const generated = accepted((await staffSdk.adminCreatePromotionCodeBatch({ client: staff.admin, throwOnError: true,
    body: { requestKey: createRandomId(), campaignId: campaign.campaignId, ruleKey: "code", label: "Runnable example", count: 2,
      batchMaximumClaims: 2, maximumClaims: 1, maximumUserClaims: 1, startsAt: terms.startsAt, endsAt: terms.endsAt },
  })).data);
  const redemption = { code: generated.codes[0].code, requestKey: createRandomId() };
  const checkIn = { campaignId: campaign.campaignId, ruleKey: "visit" };

  // Only these public commands admit rewards; a successful receipt is still a promise, not assets.
  const redeemed = accepted((await customerSdk.redeemMyPromotionCode({ client: customer.public, body: redemption, throwOnError: true })).data);
  const checkedIn = accepted((await customerSdk.claimMyPromotionCheckIn({ client: customer.public, body: checkIn, throwOnError: true })).data);
  const rewardIds = [...redeemed.rewards, ...checkedIn.rewards].map((reward) => reward.rewardId);
  expect(new Set(rewardIds).size).toBe(2);
  expect([...redeemed.rewards, ...checkedIn.rewards].every((reward) => reward.status === "pending")).toBe(true);
  const storedClaims = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, campaign.campaignId));
  expect(storedClaims).toHaveLength(2);
  expect(storedClaims.every((claim) => claim.actorUserId === customer.userId && claim.workspaceId === customer.workspaceId)).toBe(true);
  expect(new Set(storedClaims.map((claim) => claim.sourceKind))).toEqual(new Set(["redemption", "check_in"]));
  const third = await customerSdk.redeemMyPromotionCode({ client: customer.public, throwOnError: true,
    body: { code: generated.codes[1].code, requestKey: createRandomId() } });
  expect(third.data).toMatchObject({ ok: false, error: { code: "limit_reached" } });
  const stranger = await identity({ scopes: ["promotion:read", "promotion:write"] });
  expect((await customerSdk.claimMyPromotionCheckIn({ client: stranger.public, body: checkIn, throwOnError: true })).data)
    .toMatchObject({ ok: false, error: { code: "limit_reached" } });

  // Ending admission and disabling codes preserves recovery of the original accepted identities.
  accepted((await staffSdk.adminSetPromotionCampaignState({ client: staff.admin, path: { campaignId: campaign.campaignId },
    body: { state: "ended" }, throwOnError: true })).data);
  accepted((await staffSdk.adminDisablePromotionCodeBatch({ client: staff.admin, path: { batchId: generated.batch.batchId }, throwOnError: true })).data);
  const repeatedCode = accepted((await customerSdk.redeemMyPromotionCode({ client: customer.public, body: redemption, throwOnError: true })).data);
  const repeatedVisit = accepted((await customerSdk.claimMyPromotionCheckIn({ client: customer.public, body: checkIn, throwOnError: true })).data);
  expect(repeatedCode).toMatchObject({ replayed: true, rewards: [{ rewardId: redeemed.rewards[0].rewardId }] });
  expect(repeatedVisit).toMatchObject({ replayed: true, rewards: [{ rewardId: checkedIn.rewards[0].rewardId }] });
  expect((await customerSdk.claimMyPromotionCheckIn({ client: stranger.public, body: checkIn, throwOnError: true })).data.ok).toBe(false);

  for (const rewardId of rewardIds) {
    const first = await staffSdk.adminRetryPromotionReward({ client: staff.admin, path: { rewardId }, throwOnError: true });
    const repeated = await staffSdk.adminRetryPromotionReward({ client: staff.admin, path: { rewardId }, throwOnError: true });
    expect(first.data).toMatchObject({ rewardId, status: "succeeded", displayState: "credited" });
    expect(repeated.data?.fulfillmentIds).toEqual(first.data?.fulfillmentIds);
  }
  const grants = await db.select().from(billingGrantTable).where(inArray(billingGrantTable.sourceId, rewardIds));
  const fulfillments = await db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds));
  expect(grants).toHaveLength(2);
  expect(fulfillments).toHaveLength(2);
  for (const reward of [...redeemed.rewards, ...checkedIn.rewards]) {
    const [grant] = grants.filter((entry) => entry.sourceId === reward.rewardId);
    expect(grant).toMatchObject({ sourceKind: "promotion", workspaceId: customer.workspaceId,
      amount: creditRecipe.effect.amount * reward.quantity, packageId: creditRecipe.packageRef.id,
      packageRevision: creditRecipe.packageRef.revision, startsAt: Date.parse(reward.startsAt), expiresAt: Date.parse(reward.expiresAt!) });
    expect(fulfillments.filter((entry) => entry.sourceId === reward.rewardId)).toEqual([
      expect.objectContaining({ status: "succeeded", sourceKind: "promotion", grantId: grant.grantId }),
    ]);
  }
  const summary = (await customerSdk.getBillingEntitlements({ client: customer.public, path: { teamId: customer.workspaceId }, throwOnError: true })).data;
  expect(summary.enabled).toBe(false);
  expect(summary.grants.filter((grant) => grant.sourceKind === "promotion").map((grant) => grant.id).sort()).toEqual(grants.map((grant) => grant.grantId).sort());
  expect(summary.balances.find((balance) => balance.definition.id === creditRecipe.effect.wallet.id)?.available).toBe(3 * creditRecipe.effect.amount);
  expect((await customerSdk.listMyPromotionRewards({ client: stranger.public, throwOnError: true })).data.items).toHaveLength(0);

  // Trusted product metering consumes the admitted assets; no public API can select an arbitrary charge.
  let ledgerNow = Math.max(...grants.map((grant) => grant.startsAt)) + 1;
  const ledger = createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => ledgerNow });
  const charge: BalanceCharge = { kind: "credit", definition: creditRecipe.effect.wallet,
    unit: getCatalogRegistry().getWallet(creditRecipe.effect.wallet).unit.id, amount: creditRecipe.effect.amount };
  const spent = await ledger.consume({ target: { workspaceId: customer.workspaceId }, actor: { kind: "system", id: "scenario-product" },
    requestKey: createRandomId(), reason: "PB-COMBINED-02", correlationId: campaign.campaignId,
    businessOperation: "scenario-use", meter: { id: "scenario-meter", revision: 1 }, upperBound: charge.amount, charges: [charge] });
  expect(spent.ok).toBe(true);
  const [shortGrant] = grants.filter((grant) => grant.sourceId === redeemed.rewards[0].rewardId);
  expect(await db.select().from(billingBucketTable).where(eq(billingBucketTable.grantId, shortGrant.grantId))).toEqual([
    expect.objectContaining({ consumed: charge.amount, available: charge.amount, held: 0 }),
  ]);
  ledgerNow = Math.max(...grants.map((grant) => grant.expiresAt!));
  expect((await ledger.getBalanceSummary({ target: { workspaceId: customer.workspaceId } }))[0]).toMatchObject({ available: 0, held: 0, consumed: charge.amount });
  expect(await ledger.consume({ target: { workspaceId: customer.workspaceId }, actor: { kind: "system", id: "scenario-product" },
    requestKey: createRandomId(), reason: "PB-COMBINED-02-expired", correlationId: campaign.campaignId,
    businessOperation: "scenario-use", meter: { id: "scenario-meter", revision: 1 }, upperBound: charge.amount, charges: [charge] }))
    .toEqual({ ok: false, code: "insufficient_balance" });
  await assertAssetLedger({ workspaceId: customer.workspaceId, rewardIds });
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, campaign.campaignId))).toHaveLength(2);
});

test.skipIf(!creditRecipe)("PB-WELCOME-01/PB-WELCOME-02: admin configures finite gifts; verification without referral fixes the original schedule", async () => {
  if (!creditRecipe) {
    return;
  }
  const staff = await identity({ role: "admin", scopes: ["admin:read", "admin:write"] });
  const now = Date.now();
  const terms: CampaignTerms = {
    name: "Finite no-referral welcome example", startsAt: now - HOUR_MS, endsAt: now + DAY_MS,
    limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
    rules: [{ key: "welcome", kind: "onboarding", combinesWithReferral: true,
      conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: creditRecipe.packageRef, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 3600 },
      schedule: { interval: "day", every: 1, occurrences: 7 } }],
  };
  const campaign = await publish({ client: staff.admin, terms });
  const exhausted = await publish({ client: staff.admin, terms: { ...terms, name: "Independent exhausted welcome example",
    limits: { ...terms.limits, budgetUnits: 0 } } });
  const user = await createRegistrationAccount({ email: `${createRandomId()}@example.com` });
  expect(await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id })).toBeNull();
  const verifiedAt = Date.now();
  // Use the real first-verification batch, intentionally omit the wakeup to exercise durable recovery.
  await db.$client.batch([
    db.$client.prepare('UPDATE user SET emailVerified = 1, emailVerifiedAt = ? WHERE id = ?').bind(verifiedAt, user.id),
    ...createD1PromotionAccountRepo({ database: db.$client, now: Date.now, newId: () => crypto.randomUUID() }).prepareEmailVerified({ userId: user.id, admissionsEnabled: true }),
  ]);
  const workspace = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id });
  if (!workspace) {
    throw new Error("example_personal_workspace_missing");
  }
  const onboarding = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: createApplicationPromotionClaims(), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
  expect(await onboarding.processVerifiedAccount({ userId: user.id, now: verifiedAt })).toMatchObject({ ok: true });
  expect(await onboarding.processVerifiedAccount({ userId: user.id, now: verifiedAt + DAY_MS })).toMatchObject({ ok: true });
  const registration = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(registration).toEqual([expect.objectContaining({ referrerUserId: null, referralCode: null, verifiedAt })]);
  const enrollments = await db.select().from(promotionEnrollmentTable).where(and(eq(promotionEnrollmentTable.userId, user.id), eq(promotionEnrollmentTable.campaignId, campaign.campaignId)));
  expect(enrollments).toHaveLength(1);
  expect(enrollments[0]).toMatchObject({ sourceKind: "onboarding", sourceId: registration[0].registrationId,
    targetUserId: user.id, workspaceId: workspace.id, startsAt: verifiedAt, campaignRevision: 1 });
  const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollments[0].claimId!))
    .orderBy(promotionRewardTable.occurrence);
  const rewardIds = rewards.map((reward) => reward.rewardId);
  expect(rewards).toHaveLength(7);
  expect(rewards.map((reward) => [reward.occurrence, reward.startsAt])).toEqual(
    [0, 1, 2, 3, 4, 5, 6].map((occurrence) => [occurrence, verifiedAt + occurrence * DAY_MS]));
  expect(rewards.every((reward) => reward.expiresAt === reward.startsAt + HOUR_MS && reward.campaignRevision === 1)).toBe(true);
  expect(rewards.every((reward) => reward.targetUserId === user.id && reward.workspaceId === workspace.id
    && reward.packageId === creditRecipe.packageRef.id && reward.packageRevision === creditRecipe.packageRef.revision
    && reward.quantity === 1 && reward.sourceKind === "onboarding" && reward.sourceId === registration[0].registrationId)).toBe(true);
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, campaign.campaignId))).toEqual([
    expect.objectContaining({ claimId: enrollments[0].claimId, actorUserId: user.id, targetUserId: user.id,
      workspaceId: workspace.id, sourceKind: "onboarding", sourceId: registration[0].registrationId, budgetUnits: 7 }),
  ]);
  const customer = clients({ secret: await credential({ userId: user.id, scopes: ["promotion:read", "billing:read"] }) });
  const progress = (await customerSdk.getMyPromotionOverview({ client: customer.public, throwOnError: true })).data.onboarding;
  const rejected = await db.select().from(promotionEnrollmentTable).where(and(eq(promotionEnrollmentTable.userId, user.id), eq(promotionEnrollmentTable.campaignId, exhausted.campaignId)));
  expect(rejected).toEqual([expect.objectContaining({ rejectionCode: "budget_exhausted", claimId: null })]);
  expect(progress.find((item) => item.campaignId === exhausted.campaignId)).toMatchObject({ admission: "rejected", rejectionCode: "budget_exhausted", planned: 0 });
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, exhausted.campaignId))).toEqual([]);
  expect(progress.filter((item) => item.campaignId === campaign.campaignId)).toEqual([
    expect.objectContaining({ planned: 7, pending: 7, succeeded: 0, campaignRevision: 1, startsAt: new Date(verifiedAt).toISOString() }),
  ]);
  const first = rewards.find((reward) => reward.startsAt === verifiedAt);
  if (!first) {
    throw new Error("example_initial_occurrence_missing");
  }
  const dispatched = (await staffSdk.adminRetryPromotionReward({ client: staff.admin, path: { rewardId: first.rewardId }, throwOnError: true })).data;
  expect(dispatched).toMatchObject({ status: "succeeded" });
  await assertAssetLedger({ workspaceId: workspace.id, rewardIds });
  expect(await db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds))).toHaveLength(1);
  const firstSummary = (await customerSdk.getBillingEntitlements({ client: customer.public, path: { teamId: workspace.id }, throwOnError: true })).data;
  expect(firstSummary.enabled).toBe(false);
  expect(firstSummary.grants.filter((grant) => grant.sourceKind === "promotion")).toHaveLength(1);
  expect(firstSummary.balances.find((balance) => balance.definition.id === creditRecipe.effect.wallet.id)?.available)
    .toBe(creditRecipe.effect.amount * first.quantity);

  let rewardNow = verifiedAt;
  const worker = createApplicationPromotionRewards({ database: env.D1_DB, now: () => rewardNow });
  const ledger = createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => rewardNow });
  const target = { workspaceId: workspace.id };
  const actor = { userId: user.id, personalWorkspaceId: workspace.id, verified: true, suspended: false };
  const identities = [];
  for (const reward of rewards) {
    if (reward.occurrence > 0) {
      rewardNow = reward.startsAt - 1;
      expect(await worker.retry({ rewardId: reward.rewardId })).toMatchObject({ status: "pending", fulfillmentIds: [] });
      expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, reward.rewardId)).get()).toEqual(reward);
      expect(await db.select().from(billingGrantTable).where(and(eq(billingGrantTable.sourceKind, "promotion"),
        eq(billingGrantTable.sourceId, reward.rewardId)))).toEqual([]);
      expect(await db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"),
        eq(billingFulfillmentTable.sourceId, reward.rewardId)))).toEqual([]);
      expect((await ledger.getBalanceSummary({ target }))[0].available).toBe(0);
      rewardNow = reward.startsAt;
      expect(await worker.fulfill({ rewardId: reward.rewardId })).toMatchObject({ status: "succeeded", displayState: "credited" });
    }
    const grants = await db.select().from(billingGrantTable).where(and(eq(billingGrantTable.workspaceId, workspace.id),
      eq(billingGrantTable.sourceKind, "promotion"), eq(billingGrantTable.sourceId, reward.rewardId)));
    expect(grants).toHaveLength(1);
    const grant = grants[0];
    const amount = creditRecipe.effect.amount * reward.quantity;
    expect(grant).toMatchObject({ packageId: reward.packageId, packageRevision: reward.packageRevision,
      definitionId: creditRecipe.effect.wallet.id, definitionRevision: creditRecipe.effect.wallet.revision,
      amount, startsAt: reward.startsAt, expiresAt: reward.expiresAt });
    const buckets = await db.select().from(billingBucketTable).where(eq(billingBucketTable.grantId, grant.grantId));
    expect(buckets).toHaveLength(1);
    expect(buckets[0]).toMatchObject({ workspaceId: workspace.id, startsAt: grant.startsAt, expiresAt: grant.expiresAt,
      definitionId: grant.definitionId, definitionRevision: grant.definitionRevision, available: amount, held: 0, consumed: 0, expired: 0, reversed: 0 });
    const fulfillments = await db.select().from(billingFulfillmentTable).where(and(eq(billingFulfillmentTable.sourceKind, "promotion"),
      eq(billingFulfillmentTable.sourceId, reward.rewardId)));
    expect(fulfillments).toEqual([expect.objectContaining({ status: "succeeded", workspaceId: workspace.id, grantId: grant.grantId,
      packageId: reward.packageId, packageRevision: reward.packageRevision, dueAt: reward.startsAt, expiresAt: grant.expiresAt,
      effectSnapshot: expect.objectContaining({ sourceKind: "promotion", sourceId: reward.rewardId, actorId: "system:promotion",
        target, packageRef: creditRecipe.packageRef, quantity: reward.quantity, startsAt: reward.startsAt, expiresAt: grant.expiresAt }) })]);
    const identity = { rewardId: reward.rewardId, grantId: grant.grantId, bucketId: buckets[0].bucketId,
      sourceRecordId: grant.sourceRecordId, fulfillmentId: fulfillments[0].id };
    identities.push(identity);
    expect(await worker.retry({ rewardId: reward.rewardId })).toMatchObject({ status: "succeeded", fulfillmentIds: [identity.fulfillmentId] });
    for (const offset of [-1, 0, 1]) {
      rewardNow = grant.expiresAt! + offset;
      expect(await worker.getMine({ actor, rewardId: reward.rewardId })).toMatchObject({ status: "succeeded",
        displayState: offset < 0 ? "credited" : "expired", assetExpiresAt: grant.expiresAt, fulfillmentIds: [identity.fulfillmentId] });
      expect((await ledger.getBalanceSummary({ target }))[0].available).toBe(offset < 0 ? amount : 0);
    }
  }
  expect(identities[0].fulfillmentId).toBe(dispatched?.fulfillmentIds[0]);
  expect(new Set(identities.map((identity) => identity.grantId)).size).toBe(7);
  expect(new Set(identities.map((identity) => identity.bucketId)).size).toBe(7);
  expect(new Set(identities.map((identity) => identity.sourceRecordId)).size).toBe(7);
  const originalGrants = await db.select().from(billingGrantTable).where(eq(billingGrantTable.workspaceId, workspace.id)).orderBy(billingGrantTable.grantId);
  const originalBuckets = await db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, workspace.id)).orderBy(billingBucketTable.bucketId);
  const originalLedger = await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, workspace.id)).orderBy(billingLedgerTable.entryId);
  expect(originalGrants.map((grant) => grant.grantId).sort()).toEqual(identities.map((identity) => identity.grantId).sort());
  expect(originalBuckets.map((bucket) => bucket.bucketId).sort()).toEqual(identities.map((identity) => identity.bucketId).sort());
  expect(originalGrants.reduce((sum, grant) => sum + grant.amount, 0)).toBe(7 * creditRecipe.effect.amount);
  await assertAssetLedger({ workspaceId: workspace.id, rewardIds });

  for (const lateNow of [verifiedAt + 8 * DAY_MS, verifiedAt + 30 * DAY_MS]) {
    rewardNow = lateNow;
    const replay = accepted(await onboarding.processVerifiedAccount({ userId: user.id, now: rewardNow }));
    expect(replay.claims.find((claim) => claim.claim.claimId === enrollments[0].claimId)?.rewards.map((reward) => reward.rewardId).sort())
      .toEqual([...rewardIds].sort());
    for (const identity of identities) {
      expect(await worker.retry({ rewardId: identity.rewardId })).toMatchObject({ status: "succeeded", displayState: "expired",
        fulfillmentIds: [identity.fulfillmentId] });
    }
    expect((await ledger.getBalanceSummary({ target }))[0].available).toBe(0);
    expect(await db.select().from(billingGrantTable).where(eq(billingGrantTable.workspaceId, workspace.id)).orderBy(billingGrantTable.grantId)).toEqual(originalGrants);
    expect(await db.select().from(billingBucketTable).where(eq(billingBucketTable.workspaceId, workspace.id)).orderBy(billingBucketTable.bucketId)).toEqual(originalBuckets);
    expect(await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, workspace.id)).orderBy(billingLedgerTable.entryId)).toEqual(originalLedger);
    expect(await db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds)))
      .toHaveLength(7);
    expect((await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollments[0].claimId!)))
      .map((reward) => reward.rewardId).sort()).toEqual([...rewardIds].sort());
    const persistedProgress = (await customerSdk.getMyPromotionOverview({ client: customer.public, throwOnError: true })).data.onboarding;
    expect(persistedProgress.filter((item) => item.campaignId === campaign.campaignId)).toEqual([
      expect.objectContaining({ planned: 7, succeeded: 7, pending: 0, blocked: 0, canceled: 0, nextStartsAt: null,
        campaignRevision: 1, startsAt: new Date(verifiedAt).toISOString(), endsAt: new Date(rewards[6].expiresAt!).toISOString() }),
    ]);
    const customerRewards = (await customerSdk.listMyPromotionRewards({ client: customer.public, throwOnError: true })).data.items
      .filter((reward) => reward.campaignId === campaign.campaignId);
    expect(customerRewards.map((reward) => reward.rewardId).sort()).toEqual([...rewardIds].sort());
    expect(customerRewards.every((reward) => reward.status === "succeeded")).toBe(true);
  }
}, 30_000);


// Optional published recipes are selected by semantics; forks without the complete recipe skip this example.
test.skipIf(!welcomeUsageRecipe)("PB-WELCOME-03/PB-BIL-13: one hundred seven-day credits and a feature/quota trial fund native metered execution across UTC months", async () => {
  if (!welcomeUsageRecipe) {
    return;
  }
  const recipe = welcomeUsageRecipe;
  const staff = await identity({ role: "admin", scopes: ["admin:read", "admin:write"] });
  const clock = new Date();
  let boundary = Date.UTC(clock.getUTCFullYear(), clock.getUTCMonth() + 1, 1);
  if (boundary - DAY_MS <= Date.now() + HOUR_MS) {
    boundary = Date.UTC(clock.getUTCFullYear(), clock.getUTCMonth() + 2, 1);
  }
  const verifiedAt = boundary - DAY_MS;
  const expiresAt = verifiedAt + 7 * DAY_MS;
  const monthStart = Date.UTC(new Date(verifiedAt).getUTCFullYear(), new Date(verifiedAt).getUTCMonth(), 1);
  const nextMonthEnd = Date.UTC(new Date(boundary).getUTCFullYear(), new Date(boundary).getUTCMonth() + 1, 1);
  const campaigns: Array<Awaited<ReturnType<typeof publish>>> = [];
  for (const [key, packageRef, quantity, validitySeconds] of [
    ["welcome-credit", recipe.creditPackage, 100, undefined],
    ["welcome-trial", recipe.trialPackage, 1, 7 * DAY_MS / 1000],
    ["sibling-trial", recipe.trialPackage, 1, 7 * DAY_MS / 1000],
  ] as const) {
    campaigns.push(await publish({ client: staff.admin, terms: {
      name: key, startsAt: Date.now() - HOUR_MS, endsAt: expiresAt + DAY_MS,
      limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1000 },
      rules: [{ key, kind: "onboarding", combinesWithReferral: true,
        conditions: { verifiedOnly: true, personalOnly: true },
        reward: { packageRef, quantity, budgetUnits: quantity, delaySeconds: 0,
          ...(validitySeconds === undefined ? {} : { validitySeconds }) } }],
    } }));
  }
  const user = await createRegistrationAccount({ email: `${createRandomId()}@example.com` });
  expect(await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id })).toBeNull();
  // Only native service clocks advance. Public SDK readers retain the Worker's actual current time.
  await db.$client.batch([
    db.$client.prepare('UPDATE user SET emailVerified = 1, emailVerifiedAt = ? WHERE id = ?').bind(verifiedAt, user.id),
    ...createD1PromotionAccountRepo({ database: db.$client, now: Date.now, newId: () => crypto.randomUUID() }).prepareEmailVerified({ userId: user.id, admissionsEnabled: true }),
  ]);
  const workspace = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id });
  if (!workspace) {
    throw new Error("welcome_usage_workspace_missing");
  }
  const target = { workspaceId: workspace.id };
  const customer = clients({ secret: await credential({ userId: user.id, scopes: ["promotion:read", "billing:read"] }) });
  const onboarding = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: createApplicationPromotionClaims(), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
  expect(await onboarding.processVerifiedAccount({ userId: user.id, now: verifiedAt })).toMatchObject({ ok: true, value: { pending: false } });
  const registration = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id)).get();
  expect(registration).toMatchObject({ verifiedAt, referrerUserId: null, referralCode: null, personalWorkspaceId: workspace.id });
  const enrollments = await db.select().from(promotionEnrollmentTable).where(eq(promotionEnrollmentTable.userId, user.id));
  expect(enrollments).toHaveLength(3);
  const promises = [];
  for (const campaign of campaigns) {
    const enrollment = enrollments.filter((item) => item.campaignId === campaign.campaignId);
    expect(enrollment).toEqual([expect.objectContaining({ sourceKind: "onboarding", sourceId: registration!.registrationId,
      targetUserId: user.id, workspaceId: workspace.id, startsAt: verifiedAt, campaignRevision: 1, rejectionCode: null })]);
    const claims = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, campaign.campaignId));
    expect(claims).toEqual([expect.objectContaining({ claimId: enrollment[0].claimId, actorUserId: user.id,
      targetUserId: user.id, workspaceId: workspace.id, sourceKind: "onboarding", sourceId: registration!.registrationId })]);
    const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollment[0].claimId!));
    expect(rewards).toHaveLength(1);
    expect(rewards[0]).toMatchObject({ targetUserId: user.id, workspaceId: workspace.id, occurrence: 0,
      campaignRevision: 1, startsAt: verifiedAt, status: "pending", sourceKind: "onboarding", sourceId: registration!.registrationId });
    promises.push(rewards[0]);
  }
  const [credit, trial, sibling] = promises;
  expect(credit).toMatchObject({ packageId: recipe.creditPackage.id, packageRevision: recipe.creditPackage.revision, quantity: 100, expiresAt: null });
  for (const reward of [trial, sibling]) {
    expect(reward).toMatchObject({ packageId: recipe.trialPackage.id, packageRevision: recipe.trialPackage.revision, quantity: 1, expiresAt });
  }
  const rewardIds = promises.map((reward) => reward.rewardId);
  let now = verifiedAt;
  const worker = createApplicationPromotionRewards({ database: env.D1_DB, now: () => now });
  const ledger = createBillingLedger({ repo: createBillingLedgerRepo({ db: drizzle(env.D1_DB.withSession("first-primary")) }), now: () => now });
  const executions = new Map<string, { target: BillingTarget; actualUsage: number }>();
  const collected: string[] = [];
  const adapters = createBillingAdapters({ resources: [], capacities: [], meters: [recipe.meter, recipe.quotaMeter].map((meter) => ({ meter,
    collect: async ({ target: actualTarget, executionId }: { target: BillingTarget; executionId: string }) => {
      const execution = executions.get(executionId);
      expect(execution?.target).toEqual(actualTarget);
      if (!execution) {
        throw new Error("welcome_usage_measured_result_missing");
      }
      collected.push(executionId);
      return execution.actualUsage;
    } })) });
  const access = createBillingAccess({ adapters });
  const usage = () => createBillingUsage({ adapters, access, runtime: createTestBillingRuntime({ database: env.D1_DB, now }) });
  const command = { target, actor: { kind: "user" as const, id: user.id }, reason: "welcome-native-meter", correlationId: createRandomId() };
  const input = { ...command, meter: recipe.meter, businessOperation: "welcome-reference-operation", requestKey: createRandomId(), upperBound: 4 };
  expect(await worker.fulfill({ rewardId: credit.rewardId })).toMatchObject({ status: "succeeded", assetExpiresAt: expiresAt });
  const funded = await welcomeAssetEvidence({ target, rewardIds });
  expect(funded.grants).toEqual([expect.objectContaining({ sourceId: credit.rewardId, amount: 100, startsAt: verifiedAt, expiresAt })]);
  expect(await usage().reserve(input)).toEqual({ ok: false, code: "feature_unavailable" });
  expect(await ledger.getOperation({ target, requestKey: input.requestKey })).toBeNull();
  expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(funded);

  expect(await worker.fulfill({ rewardId: trial.rewardId })).toMatchObject({ status: "pending" });
  const initial = await welcomeAssetEvidence({ target, rewardIds });
  expect(initial.fulfillments.filter((item) => item.sourceId === trial.rewardId).map((item) => item.status).sort())
    .toEqual(["scheduled", "succeeded", "succeeded"]);
  const quotaInput = { ...input, requestKey: createRandomId(), correlationId: createRandomId(), meter: recipe.quotaMeter, upperBound: 100 };
  const quotaHold = usageValue(await usage().reserve(quotaInput));
  expect((await ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "credit"))
    .toMatchObject({ available: 100, held: 0 });
  const quotaBlocked = { ...input, requestKey: createRandomId(), upperBound: 1 };
  const beforeQuotaFailure = await welcomeAssetEvidence({ target, rewardIds });
  expect(await usage().reserve(quotaBlocked)).toEqual({ ok: false, code: "insufficient_balance" });
  expect(await ledger.getOperation({ target, requestKey: quotaBlocked.requestKey })).toBeNull();
  expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(beforeQuotaFailure);
  usageValue(await usage().release({ ...quotaInput, operationId: quotaHold.operationId, requestKey: createRandomId(),
    certification: { kind: "never_started", evidence: "native-fixture-execution-not-dispatched" } }));

  const held = await usage().reserve(input);
  const operation = usageValue(held);
  expect(operation).toMatchObject({ target, initiatingActor: command.actor, meter: recipe.meter, upperBound: 4 });
  expect(operation.charges).toEqual(expect.arrayContaining([
    expect.objectContaining({ kind: "credit", definition: recipe.wallet, amount: 4 }),
    expect.objectContaining({ kind: "period_quota", definition: recipe.quota, amount: 4, period: { start: monthStart, end: boundary } }),
  ]));
  executions.set(input.correlationId, { target, actualUsage: 2 });
  usageValue(await usage().markStarted({ ...command, operationId: operation.operationId, requestKey: createRandomId(), evidence: "native-fixture-dispatch-record" }));
  usageValue(await usage().consume({ ...input, requestKey: createRandomId(), correlationId: createRandomId(), upperBound: 90 }));
  expect(await worker.fulfill({ rewardId: sibling.rewardId })).toMatchObject({ status: "pending" });
  const stacked = await welcomeAssetEvidence({ target, rewardIds });
  expect(stacked.grants.filter((grant) => grant.kind === "period_quota")).toHaveLength(2);
  expect((await ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "period_quota"))
    .toMatchObject({ available: 6, held: 4, consumed: 90, period: { start: monthStart, end: boundary } });
  expect(await usage().consume({ ...quotaInput, requestKey: createRandomId(), upperBound: 7 }))
    .toEqual({ ok: false, code: "insufficient_balance" });
  expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(stacked);
  const originalAllocations = await db.select().from(billingAllocationTable).where(eq(billingAllocationTable.operationId, operation.operationId)).orderBy(billingAllocationTable.allocationId);
  expect(originalAllocations).toHaveLength(2);
  expect(originalAllocations.map((allocation) => allocation.amount)).toEqual([4, 4]);
  const originalBuckets = stacked.buckets.filter((bucket) => originalAllocations.some((allocation) => allocation.bucketId === bucket.bucketId));
  expect(originalBuckets.map((bucket) => bucket.kind).sort()).toEqual(["credit", "period_quota"]);
  expect(originalBuckets.map((bucket) => stacked.grants.find((grant) => grant.grantId === bucket.grantId)?.sourceId).sort())
    .toEqual([credit.rewardId, trial.rewardId].sort());

  now = boundary - 1;
  expect(usageValue(await usage().quote({ ...input, usage: 1 })).approvedCharges.find((charge) => charge.kind === "period_quota")?.period)
    .toEqual({ start: monthStart, end: boundary });
  for (const offset of [0, 1]) {
    now = boundary + offset;
    expect(usageValue(await usage().quote({ ...input, usage: 1 })).approvedCharges.find((charge) => charge.kind === "period_quota")?.period)
      .toEqual({ start: boundary, end: nextMonthEnd });
    expect((await ledger.getBalanceSummary({ target })).filter((balance) => balance.kind === "period_quota"))
      .toEqual(expect.arrayContaining([
        expect.objectContaining({ available: 0, held: 4, consumed: 90, period: { start: monthStart, end: boundary } }),
        expect.objectContaining({ available: 100, held: 0, consumed: 0, period: { start: boundary, end: nextMonthEnd } }),
      ]));
    expect((await welcomeAssetEvidence({ target, rewardIds })).grants.filter((grant) => grant.kind === "credit"))
      .toEqual(funded.grants);
  }
  const refreshed = await welcomeAssetEvidence({ target, rewardIds });
  expect(refreshed.grants).toHaveLength(7);
  expect(refreshed.fulfillments).toHaveLength(7);
  for (const reward of [trial, sibling]) {
    expect(refreshed.grants.filter((grant) => grant.sourceId === reward.rewardId && grant.kind === "period_quota")
      .map((grant) => ({ amount: grant.amount, mode: grant.mode, startsAt: grant.startsAt, expiresAt: grant.expiresAt,
        periodStart: grant.periodStart, periodEnd: grant.periodEnd })).sort((first, second) => first.startsAt - second.startsAt))
      .toEqual([
        { amount: 100, mode: "base", startsAt: verifiedAt, expiresAt: boundary, periodStart: monthStart, periodEnd: boundary },
        { amount: 100, mode: "base", startsAt: boundary, expiresAt, periodStart: boundary, periodEnd: nextMonthEnd },
      ]);
    expect(refreshed.grants.filter((grant) => grant.sourceId === reward.rewardId && grant.kind === "feature"))
      .toEqual([expect.objectContaining({ amount: 1, startsAt: verifiedAt, expiresAt })]);
  }
  expect(await usage().reserve(input)).toEqual(held);
  usageValue(await usage().consume({ ...input, requestKey: createRandomId(), correlationId: createRandomId(), upperBound: 1 }));
  const creditHoldInput = { ...input, requestKey: createRandomId(), correlationId: createRandomId(), upperBound: 5 };
  const creditHold = usageValue(await usage().reserve(creditHoldInput));
  const creditBlocked = { ...input, requestKey: createRandomId(), upperBound: 1 };
  const beforeCreditFailure = await welcomeAssetEvidence({ target, rewardIds });
  expect((await ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "credit"))
    .toMatchObject({ available: 0, held: 9, consumed: 91 });
  expect((await ledger.getBalanceSummary({ target })).find((balance) => balance.period?.start === boundary))
    .toMatchObject({ available: 94, held: 5, consumed: 1 });
  expect(await usage().reserve(creditBlocked)).toEqual({ ok: false, code: "insufficient_balance" });
  expect(await ledger.getOperation({ target, requestKey: creditBlocked.requestKey })).toBeNull();
  expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(beforeCreditFailure);
  usageValue(await usage().release({ ...creditHoldInput, operationId: creditHold.operationId, requestKey: createRandomId(),
    certification: { kind: "never_started", evidence: "native-fixture-credit-probe-not-dispatched" } }));
  for (const rewardId of rewardIds) {
    expect(await worker.retry({ rewardId })).toMatchObject({ status: "succeeded" });
  }
  const fixed = await welcomeAssetEvidence({ target, rewardIds });
  for (const offset of [-1, 0, 1]) {
    now = expiresAt + offset;
    const summary = await getSummary({ target, runtime: createTestBillingRuntime({ database: env.D1_DB, now }) });
    expect(summary.entitlements.some((entry) => entry.kind === "feature" && entry.ref.id === recipe.feature.id)).toBe(offset < 0);
    expect((await ledger.getBalanceSummary({ target })).find((balance) => balance.kind === "credit"))
      .toMatchObject({ available: offset < 0 ? 5 : 0, held: 4, consumed: 91, nextExpiry: offset < 0 ? expiresAt : null });
    if (offset >= 0) {
      expect(await usage().reserve({ ...input, requestKey: createRandomId() })).toEqual({ ok: false, code: "feature_unavailable" });
    }
    expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(fixed);
  }
  expect(await onboarding.processVerifiedAccount({ userId: user.id, now })).toMatchObject({ ok: true, value: { pending: false } });
  for (const rewardId of rewardIds) {
    expect(await worker.retry({ rewardId })).toMatchObject({ status: "succeeded", displayState: "expired", assetExpiresAt: expiresAt });
  }
  expect(await usage().reserve(input)).toEqual(held);
  const settlement = { ...command, actor: { kind: "system" as const, id: "welcome-fixture-recovery" },
    operationId: operation.operationId, executionId: input.correlationId, requestKey: createRandomId(), evidence: "native-fixture-measured-result" };
  const committed = usageValue(await usage().commit(settlement));
  expect(committed).toMatchObject({ state: "committed", actualUsage: 2, meter: recipe.meter, target, initiatingActor: command.actor });
  expect(committed.settledCharges).toEqual(operation.charges.map((charge) => ({ ...charge, amount: 2 })));
  const settled = await welcomeAssetEvidence({ target, rewardIds });
  expect(settled.grants).toEqual(fixed.grants);
  expect(settled.sources).toEqual(fixed.sources);
  expect(settled.fulfillments).toEqual(fixed.fulfillments);
  const pinnedIds = originalAllocations.map((allocation) => allocation.bucketId);
  expect(settled.buckets.filter((bucket) => !pinnedIds.includes(bucket.bucketId)))
    .toEqual(fixed.buckets.filter((bucket) => !pinnedIds.includes(bucket.bucketId)));
  const addedEntries = settled.entries.filter((entry) => !fixed.entries.some((old) => old.entryId === entry.entryId));
  expect(addedEntries).toHaveLength(2);
  expect(addedEntries.map((entry) => entry.bucketId).sort()).toEqual([...pinnedIds].sort());
  expect(settled.buckets.find((bucket) => bucket.kind === "credit"))
    .toMatchObject({ available: 0, held: 0, consumed: 93, expired: 7, reversed: 0, expiresAt });
  expect(settled.buckets.find((bucket) => bucket.bucketId === originalBuckets.find((item) => item.kind === "period_quota")!.bucketId))
    .toMatchObject({ available: 0, held: 0, consumed: 92, expired: 8, reversed: 0, periodStart: monthStart, periodEnd: boundary });
  expect(await db.select().from(billingAllocationTable).where(eq(billingAllocationTable.operationId, operation.operationId)).orderBy(billingAllocationTable.allocationId))
    .toEqual(originalAllocations.map((allocation) => ({ ...allocation, consumed: 2 })));
  expect(collected).toEqual([input.correlationId]);
  expect(await usage().commit(settlement)).toEqual({ ok: true, value: committed });
  expect(await welcomeAssetEvidence({ target, rewardIds })).toEqual(settled);

  expect((await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.targetUserId, user.id)))
    .map((reward) => reward.rewardId).sort()).toEqual([...rewardIds].sort());
  const currentSummary = (await customerSdk.getBillingEntitlements({ client: customer.public,
    path: { teamId: workspace.id }, throwOnError: true })).data;
  expect(Date.now()).toBeLessThan(verifiedAt);
  const visibleGrants = currentSummary.grants.filter((grant) => grant.sourceKind === "promotion");
  expect(visibleGrants.map((grant) => grant.id).sort()).toEqual(settled.grants.map((grant) => grant.grantId).sort());
  for (const grant of settled.grants) {
    expect(visibleGrants.find((item) => item.id === grant.grantId)).toMatchObject({ status: "scheduled", amount: grant.amount,
      startsAt: new Date(grant.startsAt).toISOString(), expiresAt: new Date(grant.expiresAt!).toISOString() });
  }
  // SDK history describes persisted executions, not the future fixture's live entitlement state.
  const visible = (await customerSdk.getBillingUsageOperation({ client: customer.public,
    path: { teamId: workspace.id, operationId: operation.operationId }, throwOnError: true })).data;
  expect(visible).toMatchObject({ operationId: operation.operationId, state: "committed", actualUsage: 2, meter: recipe.meter,
    settledCharges: expect.arrayContaining([expect.objectContaining({ kind: "period_quota", amount: 2,
      period: { start: new Date(monthStart).toISOString(), end: new Date(boundary).toISOString() } })]) });
  for (const field of ["requestKey", "initiatingActor", "correlationId", "evidence", "target"]) {
    expect(visible).not.toHaveProperty(field);
  }
  const progress = (await customerSdk.getMyPromotionOverview({ client: customer.public, throwOnError: true })).data.onboarding;
  expect(progress.filter((item) => campaigns.some((campaign) => campaign.campaignId === item.campaignId)))
    .toEqual(expect.arrayContaining(campaigns.map((campaign) => expect.objectContaining({ campaignId: campaign.campaignId,
      planned: 1, succeeded: 1, pending: 0, nextStartsAt: null }))));
  const stranger = await identity({ scopes: ["promotion:read", "billing:read"] });
  expect((await customerSdk.listMyPromotionRewards({ client: stranger.public, throwOnError: true })).data.items).toEqual([]);
  expect((await customerSdk.getBillingUsageOperation({ client: stranger.public,
    path: { teamId: stranger.workspaceId, operationId: operation.operationId }, throwOnError: true })).data).toBeNull();
  const forbidden = await customerSdk.getBillingUsageOperation({ client: stranger.public,
    path: { teamId: workspace.id, operationId: operation.operationId }, throwOnError: false });
  expect(forbidden.response?.status).toBe(403);
}, 30_000);

async function publish({ client, terms }: { client: staffSdk.Client; terms: CampaignTerms }) {
  const draft = accepted((await staffSdk.adminCreatePromotionCampaign({ client, body: { terms }, throwOnError: true })).data);
  const revision = accepted((await staffSdk.adminPublishPromotionCampaign({ client, path: { campaignId: draft.campaignId },
    body: { expectedVersion: draft.draftVersion }, throwOnError: true })).data);
  expect(revision.revision).toBe(1);
  return accepted((await staffSdk.adminSetPromotionCampaignState({ client, path: { campaignId: draft.campaignId },
    body: { state: "active" }, throwOnError: true })).data);
}

async function identity({ role = "user", scopes }: { role?: "user" | "admin"; scopes: GrantedScope[] }) {
  const [user] = await db.insert(userTable).values({ email: `${createRandomId()}@example.com`, role, emailVerified: true, emailVerifiedAt: new Date() }).returning();
  const [workspace] = await db.insert(teamTable).values({ name: "Scenario personal workspace", slug: createRandomId(), personalOwnerId: user.id }).returning();
  await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  return { userId: user.id, workspaceId: workspace.id, ...clients({ secret: await credential({ userId: user.id, scopes }) }) };
}

async function credential({ userId, scopes }: { userId: string; scopes: GrantedScope[] }) {
  const generated = await generateApiKey();
  await db.insert(apiKeyTable).values({ userId, scopes, name: "Runnable scenario", keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 });
  return generated.secret;
}

function clients({ secret }: { secret: string }) {
  return {
    public: customerSdk.createApiClient({ baseUrl: "https://example.com", token: secret, fetch: routeFetch }),
    admin: staffSdk.createApiClient({ baseUrl: "https://example.com", token: secret, fetch: routeFetch }),
  };
}

const routeFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const app = new URL(request.url).pathname.startsWith(ADMIN_API_BASE_PATH) ? adminApiApp : apiApp;
  return app.fetch(request, env, createExecutionContext());
};

function accepted<Value>(result: { ok: true; value: Value } | { ok: false; error: { code: string } }): Value {
  if (!result.ok) {
    throw new Error(`scenario_refused:${result.error.code}`);
  }
  return result.value;
}

function findCreditRecipe() {
  for (const entry of getCatalogRegistry().document.packages) {
    const [effect] = entry.effects;
    if (entry.effects.length === 1 && effect?.kind === "credit_grant" && effect.eligibility === "explicit_grant"
      && effect.schedule.kind === "payment_once" && effect.expiry.kind === "after_days" && effect.expiry.days >= 1) {
      const wallet = getCatalogRegistry().getWallet(effect.wallet);
      if (wallet.scope.kind === "workspace" && Number.isSafeInteger(effect.amount * 3) && effect.amount * 3 <= wallet.unit.maximum) {
        return { packageRef: { id: entry.id, revision: entry.revision }, effect };
      }
    }
  }
  return null;
}

async function assertAssetLedger({ workspaceId, rewardIds }: { workspaceId: string; rewardIds: string[] }) {
  const grants = await db.select().from(billingGrantTable).where(and(eq(billingGrantTable.workspaceId, workspaceId), inArray(billingGrantTable.sourceId, rewardIds)));
  expect(grants.length).toBeGreaterThan(0);
  const buckets = await db.select().from(billingBucketTable).where(inArray(billingBucketTable.grantId, grants.map((grant) => grant.grantId)));
  const entries = await db.select().from(billingLedgerTable).where(eq(billingLedgerTable.workspaceId, workspaceId));
  for (const bucket of buckets) {
    const records = entries.filter((entry) => entry.bucketId === bucket.bucketId);
    const grant = grants.find((item) => item.grantId === bucket.grantId);
    expect(bucket.available + bucket.held + bucket.consumed + bucket.expired + bucket.reversed).toBe(grant?.amount);
    expect([bucket.available, bucket.held, bucket.consumed, bucket.expired, bucket.reversed].every((amount) => Number.isSafeInteger(amount) && amount >= 0)).toBe(true);
    expect(bucket.available).toBe(records.reduce((sum, entry) => sum + entry.availableDelta, 0));
    expect(bucket.held).toBe(records.reduce((sum, entry) => sum + entry.heldDelta, 0));
    expect(bucket.consumed).toBe(records.reduce((sum, entry) => sum + entry.consumedDelta, 0));
    expect(bucket.expired).toBe(records.reduce((sum, entry) => sum + entry.expiredDelta, 0));
    expect(bucket.reversed).toBe(records.reduce((sum, entry) => sum + entry.reversedDelta, 0));
  }
}


function findWelcomeUsageRecipe() {
  const registry = getCatalogRegistry();
  for (const entry of registry.document.packages) {
    const [credit] = entry.effects;
    if (entry.effects.length !== 1 || credit?.kind !== "credit_grant" || credit.amount !== 1
      || credit.eligibility !== "explicit_grant" || credit.schedule.kind !== "payment_once"
      || credit.expiry.kind !== "after_days" || credit.expiry.days !== 7) {
      continue;
    }
    const wallet = registry.getWallet(credit.wallet);
    if (wallet.scope.kind !== "workspace" || wallet.unit.maximum < 100) {
      continue;
    }
    for (const trial of registry.document.packages) {
      const feature = trial.effects.find((effect) => effect.kind === "feature");
      const quota = trial.effects.find((effect) => effect.kind === "period_quota");
      if (trial.effects.length !== 2 || feature?.kind !== "feature" || quota?.kind !== "period_quota"
        || feature.validity !== "grant_window" || quota.validity !== "grant_window" || quota.mode !== "base" || quota.amount !== 100) {
        continue;
      }
      const featureDefinition = registry.getEntitlement(feature.entitlement);
      const quotaDefinition = registry.getEntitlement(quota.entitlement);
      if (featureDefinition.scope.kind !== "workspace" || quotaDefinition.scope.kind !== "workspace"
        || quotaDefinition.kind !== "period_quota" || quotaDefinition.period.interval !== "month"
        || quotaDefinition.period.anchor !== "calendar_utc"
        || quotaDefinition.unit.maximum < 100) {
        continue;
      }
      const meters = registry.document.meters.filter((meter) => meter.scope.kind === "workspace" && meter.usageUnit.maximum >= 100
        && meter.requiredFeatures.length === 1 && sameRef({ first: meter.requiredFeatures[0], second: feature.entitlement }));
      const quotaMeter = meters.find((meter) => meter.debits.length === 1 && meter.debits.every((debit) => debit.kind === "period_quota"
        && sameRef({ first: debit.entitlement, second: quota.entitlement }) && debit.strategy.kind === "per_unit" && debit.strategy.amount === 1));
      const meter = meters.find((item) => item.debits.length === 2 && item.debits.some((debit) => debit.kind === "credit"
        && sameRef({ first: debit.wallet, second: credit.wallet }) && debit.strategy.kind === "per_unit" && debit.strategy.amount === 1)
        && item.debits.some((debit) => debit.kind === "period_quota" && sameRef({ first: debit.entitlement, second: quota.entitlement })
          && debit.strategy.kind === "per_unit" && debit.strategy.amount === 1));
      if (quotaMeter && meter) {
        return { creditPackage: { id: entry.id, revision: entry.revision }, trialPackage: { id: trial.id, revision: trial.revision },
          wallet: credit.wallet, feature: feature.entitlement, quota: quota.entitlement,
          meter: { id: meter.id, revision: meter.revision }, quotaMeter: { id: quotaMeter.id, revision: quotaMeter.revision } };
      }
    }
  }
  return null;
}

function usageValue<Value>(result: { ok: true; value: Value } | { ok: false; code: string }): Value {
  if (!result.ok) {
    throw new Error(`welcome_usage_refused:${result.code}`);
  }
  return result.value;
}

async function welcomeAssetEvidence({ target, rewardIds }: { target: BillingTarget; rewardIds: string[] }) {
  const scopeKey = targetKey(target);
  const [sources, grants, fulfillments, buckets, entries, events] = await Promise.all([
    db.select().from(billingSourceTable).where(eq(billingSourceTable.scopeKey, scopeKey)).orderBy(billingSourceTable.sourceRecordId),
    db.select().from(billingGrantTable).where(eq(billingGrantTable.scopeKey, scopeKey)).orderBy(billingGrantTable.grantId),
    db.select().from(billingFulfillmentTable).where(inArray(billingFulfillmentTable.sourceId, rewardIds)).orderBy(billingFulfillmentTable.id),
    db.select().from(billingBucketTable).where(eq(billingBucketTable.scopeKey, scopeKey)).orderBy(billingBucketTable.bucketId),
    db.select().from(billingLedgerTable).where(eq(billingLedgerTable.scopeKey, scopeKey)).orderBy(billingLedgerTable.entryId),
    db.select().from(billingEventTable).where(eq(billingEventTable.scopeKey, scopeKey)),
  ]);
  expect(grants.length).toBeGreaterThan(0);
  expect(sources).toHaveLength(grants.length);
  for (const fulfillment of fulfillments) {
    expect(fulfillment).toMatchObject({ sourceKind: "promotion", scopeKey, workspaceId: target.workspaceId,
      effectSnapshot: expect.objectContaining({ sourceId: fulfillment.sourceId, sourceKind: "promotion", target,
        actorId: "system:promotion", packageRef: { id: fulfillment.packageId, revision: fulfillment.packageRevision } }) });
    expect(rewardIds).toContain(fulfillment.sourceId);
    const issued = grants.filter((grant) => grant.sourceKey === fulfillment.effectKey);
    if (fulfillment.status === "scheduled") {
      expect(issued).toEqual([]);
      expect(fulfillment.grantId).toBeNull();
    } else {
      expect(fulfillment.status).toBe("succeeded");
      expect(issued).toEqual([expect.objectContaining({ grantId: fulfillment.grantId })]);
    }
  }
  for (const grant of grants) {
    const source = sources.filter((item) => item.sourceRecordId === grant.sourceRecordId);
    expect(source).toEqual([expect.objectContaining({ sourceKind: "promotion", sourceId: grant.sourceId, sourceKey: grant.sourceKey,
      scopeKey, workspaceId: target.workspaceId })]);
    const fulfillment = fulfillments.filter((item) => item.grantId === grant.grantId);
    expect(fulfillment).toHaveLength(1);
    expect(grant).toMatchObject({ sourceKind: "promotion", scopeKey, workspaceId: target.workspaceId,
      sourceId: fulfillment[0].sourceId, amount: grant.kind === "feature" ? 1 : 100,
      packageId: fulfillment[0].packageId, packageRevision: fulfillment[0].packageRevision, effectId: fulfillment[0].effectId,
      sourceKey: fulfillment[0].effectKey, startsAt: fulfillment[0].effectSnapshot.startsAt, expiresAt: fulfillment[0].effectSnapshot.expiresAt });
    const issued = events.filter((event) => event.grantId === grant.grantId && ["credits.granted", "grant.issued"].includes(event.type));
    expect(issued).toEqual([expect.objectContaining({ sourceId: grant.sourceId, sourceKey: grant.sourceKey,
      fulfillmentId: fulfillment[0].id, scopeKey, workspaceId: target.workspaceId })]);
    expect(buckets.filter((bucket) => bucket.grantId === grant.grantId)).toHaveLength(grant.kind === "feature" ? 0 : 1);
  }
  for (const bucket of buckets) {
    const grant = grants.find((item) => item.grantId === bucket.grantId);
    expect(grant).toBeDefined();
    expect(bucket).toMatchObject({ scopeKey, workspaceId: target.workspaceId, definitionId: grant!.definitionId,
      definitionRevision: grant!.definitionRevision, unit: grant!.unit, startsAt: grant!.startsAt, expiresAt: grant!.expiresAt,
      periodStart: grant!.periodStart, periodEnd: grant!.periodEnd });
  }
  for (const entry of entries) {
    expect(buckets.some((bucket) => bucket.bucketId === entry.bucketId)).toBe(true);
    expect(events.filter((event) => event.eventId === entry.eventId)).toEqual([expect.objectContaining({ scopeKey, workspaceId: target.workspaceId })]);
  }
  await assertAssetLedger({ workspaceId: target.workspaceId, rewardIds });
  return { sources, grants, fulfillments, buckets, entries };
}
