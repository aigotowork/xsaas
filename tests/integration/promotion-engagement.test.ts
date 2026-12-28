/** @aiPurpose Verify real D1 first-verification, frozen welcome promises and racing recovery after a lost callback. */
import { createD1PromotionClaimsRepo, createD1PromotionAccountRepo, createD1OnboardingRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { createApplicationPersonalWorkspaceService } from "@xsaas/saas-server/composition/teams/workspaces.ts";
import { env } from "cloudflare:workers";
import { and, eq } from "drizzle-orm";
import { describe, expect, test } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { promotionCampaignRevisionTable, promotionCampaignTable, promotionClaimTable, promotionEnrollmentTable, promotionRegistrationTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createPromotionClaimsService } from "@xsaas/saas-server/modules/promotion/claims/service.ts";
import { createPromotionOnboardingService } from "@xsaas/saas-server/modules/promotion/onboarding/service.ts";
import { createRegistrationAccount } from "./helpers/promotion-auth";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";

describe("Promotion engagement on real D1", () => {
  test("PB-RECOVERY-01: a fixed verification snapshot admits its first claim after campaign end and disabled new admission", async () => {
    const setup = await seed();
    const db = getDB();
    await db.update(promotionCampaignTable).set({ state: "ended" }).where(eq(promotionCampaignTable.campaignId, setup.campaignId));
    const claims = createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => false, now: Date.now, newId: createRandomId });
    const service = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: claims, ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
    const restored = await service.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 10 * 86_400_000 });
    expect(restored.ok).toBe(true);
    const [enrollment] = await db.select().from(promotionEnrollmentTable).where(and(
      eq(promotionEnrollmentTable.userId, setup.userId), eq(promotionEnrollmentTable.campaignId, setup.campaignId),
    ));
    expect(enrollment).toMatchObject({ startsAt: setup.verifiedAt, campaignRevision: 1, workspaceId: setup.workspaceId });
    expect(enrollment.claimId).not.toBeNull();
    const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollment.claimId ?? ""));
    expect(rewards).toHaveLength(3);
    expect(rewards.map((reward) => reward.startsAt).sort()).toEqual([
      setup.verifiedAt, setup.verifiedAt + 86_400_000, setup.verifiedAt + 172_800_000,
    ]);
    expect(rewards.every((reward) => reward.expiresAt === reward.startsAt + 604_800_000)).toBe(true);
    expect(await service.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 20 * 86_400_000 }))
      .toMatchObject({ ok: true, value: { pending: false } });
    expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollment.claimId ?? ""))).toHaveLength(3);
  });

  test("a lost Auth wakeup and two recovery workers produce one finite no-referral gift", async () => {
    const setup = await seed();
    const service = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => true, now: Date.now, newId: createRandomId }), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
    const results = await Promise.all([
      service.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 1000 }),
      service.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 2000 }),
    ]);
    expect(results.every((result) => result.ok)).toBe(true);
    const db = getDB();
    const claims = await db.select().from(promotionClaimTable).where(and(eq(promotionClaimTable.actorUserId, setup.userId), eq(promotionClaimTable.campaignId, setup.campaignId)));
    const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, claims[0].claimId));
    expect(claims).toHaveLength(1);
    expect(rewards).toHaveLength(3);
    expect(rewards.map((reward) => reward.startsAt).sort()).toEqual([
      setup.verifiedAt, setup.verifiedAt + 86_400_000, setup.verifiedAt + 172_800_000,
    ]);
    expect(rewards.every((reward) => reward.expiresAt === reward.startsAt + 604_800_000)).toBe(true);
    expect(rewards.every((reward) => reward.workspaceId === setup.workspaceId)).toBe(true);
    expect(await service.recover({ limit: 20, now: setup.verifiedAt + 20 * 86_400_000 })).toMatchObject({ failed: 0 });
    const repeated = await service.processVerifiedAccount({ userId: setup.userId });
    expect(repeated).toMatchObject({ ok: true, value: { pending: false } });
    expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, claims[0].claimId))).toHaveLength(3);
  });

  test("verification snapshot survives a campaign revision and committed rewards replay while admissions are disabled", async () => {
    const setup = await seed();
    const db = getDB();
    await db.insert(promotionCampaignRevisionTable).values({ campaignId: setup.campaignId, revision: 2,
      terms: { ...setup.terms, rules: setup.terms.rules.map((rule) => ({ ...rule,
        reward: { packageRef: { id: "later-package", revision: 2 }, quantity: 9, budgetUnits: 1, delaySeconds: 0 },
      })) }, publishedAt: setup.verifiedAt + 1 });
    await db.update(promotionCampaignTable).set({ activeRevision: 2 }).where(eq(promotionCampaignTable.campaignId, setup.campaignId));
    const service = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => true, now: Date.now, newId: createRandomId }), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
    const admitted = await service.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 5000 });
    expect(admitted.ok).toBe(true);
    if (admitted.ok) {
      expect(admitted.value.enrollments.find((item) => item.campaignId === setup.campaignId)).toMatchObject({ campaignRevision: 1, startsAt: setup.verifiedAt });
    }
    const [enrollment] = await db.select().from(promotionEnrollmentTable).where(and(eq(promotionEnrollmentTable.userId, setup.userId), eq(promotionEnrollmentTable.campaignId, setup.campaignId)));
    const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollment.claimId ?? ""));
    expect(rewards.every((reward) => reward.packageId === setup.terms.rules[0].reward?.packageRef.id && reward.packageRevision === 1)).toBe(true);
    await db.update(promotionCampaignTable).set({ state: "ended" }).where(eq(promotionCampaignTable.campaignId, setup.campaignId));
    await db.update(promotionRegistrationTable).set({ processedAt: null }).where(eq(promotionRegistrationTable.userId, setup.userId));
    const disabled = createPromotionOnboardingService({ repo: createD1OnboardingRepo({ db: getDB() }), claims: createPromotionClaimsService({ repo: createD1PromotionClaimsRepo({ database: env.D1_DB.withSession("first-primary") }), admissionsEnabled: () => false, now: Date.now, newId: createRandomId }), ensureWorkspace: createApplicationPersonalWorkspaceService().ensurePersonalWorkspace, now: Date.now });
    expect(await disabled.processVerifiedAccount({ userId: setup.userId, now: setup.verifiedAt + 10_000 })).toMatchObject({ ok: true, value: { pending: false } });
    expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.claimId, enrollment.claimId ?? ""))).toHaveLength(3);
  });
});

async function seed() {
  const db = getDB();
  const offeredAt = Date.now();
  const terms: CampaignTerms = {
    name: `Engagement ${crypto.randomUUID()}`, startsAt: offeredAt - 10_000, endsAt: offeredAt + 86_400_000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 10_000 },
    rules: [{ key: "newcomer", kind: "onboarding", combinesWithReferral: true,
      conditions: { verifiedOnly: true, personalOnly: true, registeredAfter: offeredAt - 10_000 },
      reward: { packageRef: { id: "configured-fixture-package", revision: 1 }, quantity: 1,
        budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 },
      schedule: { interval: "day", every: 1, occurrences: 3, endsAfterSeconds: 259_200 } }],
  };
  const [campaign] = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms,
    draftVersion: 1, activeRevision: 1, createdAt: offeredAt - 10_000, updatedAt: offeredAt - 10_000 }).returning();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1,
    terms, publishedAt: offeredAt - 10_000 });
  const user = await createRegistrationAccount({ email: `promotion-${crypto.randomUUID()}@example.com` });
  const verifiedAt = Date.now();
  // Simulate a process dying immediately after the actual verification batch, before any wakeup.
  await db.$client.batch([
    db.$client.prepare('UPDATE user SET emailVerified = 1, emailVerifiedAt = ? WHERE id = ?').bind(verifiedAt, user.id),
    ...createD1PromotionAccountRepo({ database: db.$client, now: Date.now, newId: () => crypto.randomUUID() }).prepareEmailVerified({ userId: user.id, admissionsEnabled: true }),
  ]);
  const workspace = await createApplicationPersonalWorkspaceService().ensurePersonalWorkspace({ userId: user.id });
  expect(workspace).not.toBeNull();
  const [registration] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(registration.referrerUserId).toBeNull();
  expect(registration.offersJson?.some((offer) => offer.campaignId === campaign.campaignId)).toBe(true);
  expect((await db.select().from(userTable).where(eq(userTable.id, user.id)))[0].emailVerified).not.toBeNull();
  return { userId: user.id, campaignId: campaign.campaignId, workspaceId: workspace?.id, verifiedAt, terms };
}
