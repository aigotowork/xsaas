/** @aiPurpose Validate account-registration atomicity and first-verification recovery on real workerd D1. */
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { userTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionRegistrationTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { createRegistrationAccount, verifyRegistrationAccount } from "./helpers/promotion-auth";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";

const runtime = vi.hoisted(() => ({ admissionsEnabled: true }));
beforeEach(() => {
  runtime.admissionsEnabled = true;
});

test.each(["password", "google", "github", "oidc"] as const)("%s creates a durable registration in the same D1 account batch", async (method) => {
  const db = getDB();
  const user = await createRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled,
    method, candidate: null,
    email: `promotion-${crypto.randomUUID()}@example.test`, verified: method === "google",
  });
  const [registration] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(registration).toMatchObject({ userId: user.id, method, referrerUserId: null, referralCode: null, processedAt: null });
  expect(Boolean(registration.verifiedAt)).toBe(method === "google");
  if (method === "google") {
    expect(Array.isArray(registration.offersJson)).toBe(true);
  } else {
    expect(registration.offersJson).toBeNull();
  }
});

test("a registration statement failure rolls back user creation in actual D1", async () => {
  const db = getDB();
  const email = `promotion-rollback-${crypto.randomUUID()}@example.test`;
  await db.$client.prepare(`CREATE TRIGGER promotion_test_registration_failure BEFORE INSERT ON promotion_registration
    BEGIN SELECT RAISE(ABORT, 'registration batch rejected'); END`).run();
  try {
    await expect(createRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, method: "password", candidate: null, email })).rejects.toThrow();
    const users = await db.select().from(userTable).where(eq(userTable.email, email));
    expect(users).toHaveLength(0);
  } finally {
    await db.$client.prepare("DROP TRIGGER promotion_test_registration_failure").run();
  }
});

test("offer pause and disabled admissions cannot rewrite the original durable admission", async () => {
  const db = getDB();
  const { campaign, terms } = await activeCampaign();
  const user = await createRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, method: "password", candidate: null, email: `promotion-verify-${crypto.randomUUID()}@example.test` });
  await verifyRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, userId: user.id });
  const [first] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  const canonical = await db.select({ emailVerified: userTable.emailVerified }).from(userTable).where(eq(userTable.id, user.id));
  expect(first.offersJson).toContainEqual({ campaignId: campaign.campaignId, campaignRevision: 1, ruleKey: "welcome", terms });
  await db.update(promotionCampaignTable).set({ state: "paused" }).where(eq(promotionCampaignTable.campaignId, campaign.campaignId));
  runtime.admissionsEnabled = false;
  await Promise.all([verifyRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, userId: user.id }), verifyRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, userId: user.id })]);
  const [repeated] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(repeated).toEqual(first);
  expect(await db.select({ emailVerified: userTable.emailVerified }).from(userTable).where(eq(userTable.id, user.id))).toEqual(canonical);
  expect(repeated.processedAt).toBeNull();
});

test.each(["password", "google"] as const)("disabled first verification keeps an empty %s snapshot after later enablement", async (method) => {
  const db = getDB();
  await activeCampaign();
  runtime.admissionsEnabled = false;
  const user = await createRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled,
    method, candidate: null,
    email: `promotion-disabled-${crypto.randomUUID()}@example.test`, verified: method === "google",
  });
  if (method === "password") {
    await verifyRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, userId: user.id });
  }
  const [first] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(first.verifiedAt).not.toBeNull();
  expect(first.offersJson).toEqual([]);
  const canonical = await db.select({ emailVerified: userTable.emailVerified }).from(userTable).where(eq(userTable.id, user.id));
  runtime.admissionsEnabled = true;
  await verifyRegistrationAccount({ admissionsEnabled: runtime.admissionsEnabled, userId: user.id });
  const [repeated] = await db.select().from(promotionRegistrationTable).where(eq(promotionRegistrationTable.userId, user.id));
  expect(repeated).toEqual(first);
  expect(await db.select({ emailVerified: userTable.emailVerified }).from(userTable).where(eq(userTable.id, user.id))).toEqual(canonical);
});

async function activeCampaign() {
  const db = getDB();
  const now = Date.now();
  const terms: CampaignTerms = {
    name: "Integration welcome", startsAt: now - 60_000, endsAt: now + 60_000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
    rules: [{ key: "welcome", kind: "onboarding", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true }],
  };
  const [campaign] = await db.insert(promotionCampaignTable).values({ state: "active", draft: terms, draftVersion: 1, activeRevision: 1, createdAt: now, updatedAt: now }).returning();
  await db.insert(promotionCampaignRevisionTable).values({ campaignId: campaign.campaignId, revision: 1, terms, publishedAt: now });
  return { campaign, terms };
}
