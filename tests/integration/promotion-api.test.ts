/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Exercise registered staff/customer Promotion routes through real D1 and Billing without provider writes. */

import { env } from "cloudflare:workers";
import { createExecutionContext } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { expect, test, vi } from "vitest";

vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()), isBillingEnabled: () => false,
}));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/app/config/server.ts")>();
  return { ...original, getServerConfig: () => {
    const config = original.getServerConfig();
    return { ...config, switches: { ...config.switches, promotionAdmissions: true } };
  } };
});

import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { API_V1_BASE_PATH, ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { apiKeyTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import { billingGrantTable } from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { createApplicationPromotionRewards } from "@xsaas/saas-server/composition/promotion/billing.ts";
import { billingSummarySchema } from "@xsaas/saas-server/modules/api/schemas/billing-platform.schema.ts";
import { promotionCampaignResultSchema, promotionReceiptResultSchema, promotionRewardPageResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import { adminPromotionCodeBatchCreateResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

const { api: adminApiApp } = createAdminApplication();
const { api: apiApp } = createPublicApplication();

const db = getDB();
const registry = getCatalogRegistry();
const rewardPackage = registry.document.packages.find((entry) => entry.effects.length > 0
  && entry.effects.every((effect) => effect.kind === "credit_grant" && effect.eligibility === "explicit_grant" && effect.schedule.kind === "payment_once"));

test.skipIf(!rewardPackage)("staff publishes a code campaign; customer redemption, replay and Billing assets keep one original source", async () => {
  if (!rewardPackage) {
    return;
  }
  const staff = await identity({ role: "admin", scopes: ["admin:read", "admin:write"] });
  const customer = await identity({ scopes: ["promotion:read", "promotion:write", "billing:read"] });
  const other = await identity({ scopes: ["promotion:read"] });
  const now = Date.now();
  const terms: CampaignTerms = {
    name: "Promotion API acceptance", startsAt: now - 1000, endsAt: now + 86_400_000,
    limits: { campaignClaims: 1, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1 },
    rules: [{ key: "redeem", kind: "redeem_package", conditions: { verifiedOnly: true, personalOnly: true },
      combinesWithReferral: true, reward: { packageRef: { id: rewardPackage.id, revision: rewardPackage.revision }, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 86_400 } }],
  };
  const created = await request({ staff: true, path: "/promotions/campaigns", secret: staff.secret, method: "POST", body: { terms } });
  expect(created.status).toBe(200);
  const draft = promotionCampaignResultSchema.parse(created.body);
  if (!draft.ok) {
    throw new Error(`campaign_refused:${draft.error.code}`);
  }
  const campaignId = draft.value.campaignId;
  const published = await request({ staff: true, path: `/promotions/campaigns/${campaignId}/publish`, secret: staff.secret, method: "POST", body: { expectedVersion: draft.value.draftVersion } });
  expect(published).toMatchObject({ status: 200, body: { ok: true } });
  expect(await request({ staff: true, path: `/promotions/campaigns/${campaignId}/state`, secret: staff.secret, method: "POST", body: { state: "active" } })).toMatchObject({ status: 200, body: { ok: true } });
  const issued = await request({ staff: true, path: "/promotions/code-batches", secret: staff.secret, method: "POST", body: {
    requestKey: createRandomId(), campaignId, ruleKey: "redeem", label: "Acceptance", count: 1, batchMaximumClaims: 1, maximumClaims: 1,
    maximumUserClaims: 1, startsAt: terms.startsAt, endsAt: terms.endsAt,
  } });
  const batch = adminPromotionCodeBatchCreateResultSchema.parse(issued.body);
  if (!batch.ok) {
    throw new Error(`batch_refused:${batch.error.code}`);
  }
  const command = { code: batch.value.codes[0].code, requestKey: createRandomId() };
  const first = await request({ path: "/promotions/redemptions", secret: customer.secret, method: "POST", body: command });
  expect(first.status).toBe(200);
  const admitted = promotionReceiptResultSchema.parse(first.body);
  if (!admitted.ok) {
    throw new Error(`redemption_refused:${admitted.error.code}`);
  }
  expect(admitted.value.rewards).toHaveLength(1);
  const rewardId = admitted.value.rewards[0].rewardId;
  expect(await request({ path: "/promotions/redemptions", secret: customer.secret, method: "POST", body: command })).toMatchObject({ status: 200, body: { ok: true, value: { replayed: true, rewards: [{ rewardId }] } } });
  const rewards = createApplicationPromotionRewards();
  await rewards.fulfill({ rewardId });
  await rewards.fulfill({ rewardId });
  const own = promotionRewardPageResponseSchema.parse((await request({ path: "/promotions/rewards", secret: customer.secret })).body);
  expect(own.items).toHaveLength(1);
  expect(own.items[0]).toMatchObject({ rewardId, status: "succeeded", displayState: "credited" });
  expect((await request({ path: "/promotions/rewards", secret: other.secret })).body).toMatchObject({ items: [] });
  expect(JSON.stringify(own)).not.toMatch(/targetUserId|workspaceId|requestKey|sourceId|providerIdempotencyKey/);
  const assets = await request({ path: `/teams/${customer.workspace.id}/billing/entitlements`, secret: customer.secret });
  const summary = billingSummarySchema.parse(assets.body);
  expect(summary.enabled).toBe(false);
  const originalGrants = await db.select().from(billingGrantTable).where(eq(billingGrantTable.sourceId, rewardId));
  expect(originalGrants).toHaveLength(rewardPackage.effects.length);
  expect(summary.grants.filter((grant) => grant.sourceKind === "promotion").map((grant) => grant.id).sort())
    .toEqual(originalGrants.map((grant) => grant.grantId).sort());
  expect(summary.balances.some((balance) => balance.available > 0)).toBe(true);
});

test("live scopes, account audience and personal ownership guard registered customer and staff operations", async () => {
  const customer = await identity({ scopes: ["promotion:read"] });
  const noScope = await identity({ scopes: ["profile:read"] });
  const team = await key({ userId: customer.user.id, teamId: customer.workspace.id, scopes: ["promotion:read", "promotion:write"] });
  const staff = await identity({ role: "admin", scopes: ["admin:read"] });
  const nonStaff = await identity({ scopes: ["admin:read"] });
  expect((await request({ path: "/promotions/rewards", secret: customer.secret })).status).toBe(200);
  expect((await request({ path: "/promotions/rewards", secret: noScope.secret })).status).toBe(403);
  expect((await request({ path: "/promotions/rewards", secret: team })).status).toBe(403);
  expect((await request({ path: "/promotions/redemptions", secret: customer.secret, method: "POST", body: {} })).status).toBe(403);
  expect((await request({ staff: true, path: "/promotions/campaigns", secret: nonStaff.secret })).status).toBe(403);
  expect((await request({ staff: true, path: "/promotions/campaigns", secret: staff.secret })).status).toBe(200);
  await db.update(userTable).set({ role: "user" }).where(eq(userTable.id, staff.user.id));
  expect((await request({ staff: true, path: "/promotions/campaigns", secret: staff.secret })).status).toBe(403);
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(eq(teamMembershipTable.teamId, customer.workspace.id));
  expect((await request({ path: "/promotions/rewards", secret: customer.secret })).status).toBe(403);
});

async function identity({ role = "user", scopes }: { role?: "admin" | "user"; scopes: GrantedScope[] }) {
  const [user] = await db.insert(userTable).values({ email: `${createRandomId()}@example.com`, emailVerified: true, emailVerifiedAt: new Date(), role }).returning();
  const [workspace] = await db.insert(teamTable).values({ name: "Promotion API fixture", slug: createRandomId(), personalOwnerId: user.id }).returning();
  await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  return { user, workspace, secret: await key({ userId: user.id, scopes }) };
}

async function key({ userId, teamId, scopes }: { userId: string; teamId?: string; scopes: GrantedScope[] }) {
  const generated = await generateApiKey();
  await db.insert(apiKeyTable).values({ userId, teamId, scopes, name: "Promotion fixture", keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 });
  return generated.secret;
}

async function request({ path, secret, staff = false, method = "GET", body }: {
  path: string; secret: string; staff?: boolean; method?: string; body?: unknown;
}) {
  const response = await (staff ? adminApiApp : apiApp).fetch(new Request(`https://example.com${staff ? ADMIN_API_BASE_PATH : API_V1_BASE_PATH}${path}`, {
    method, headers: { authorization: `Bearer ${secret}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), env, createExecutionContext());
  return { status: response.status, body: await response.json() };
}
