/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Verify normal Promotion permissions through generated clients, registered APIs and local D1 facts. */

import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { and, eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

const switches = vi.hoisted(() => ({ admissions: true }));
vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()), isBillingEnabled: () => false,
}));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/app/config/server.ts")>();
  return { ...original, getServerConfig: () => {
    const config = original.getServerConfig();
    return { ...config, switches: { ...config.switches, promotionAdmissions: switches.admissions } };
  } };
});

import { createPublicApplication } from "@xsaas/saas-server/composition/public.ts";
import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { promotionCampaignTable, promotionClaimTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { apiKeyTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { validateCampaignPackage } from "@xsaas/saas-server/modules/promotion/campaigns/catalog.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { promotionCampaignResultSchema, promotionReceiptResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import { adminPromotionCodeBatchCreateResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { claimMyPromotionCheckIn, createApiClient, listMyPromotionRewards, redeemMyPromotionCode } from "@xsaas/app/clients/sdk/src/index.ts";
import { adminBanUser, adminCreatePromotionCampaign, adminCreatePromotionCodeBatch, adminListPromotionCampaigns, adminListPromotionRewards, adminPreviewPromotionCampaign, adminPublishPromotionCampaign, adminSetPromotionCampaignState, adminSetUserRole, adminUnbanUser, createApiClient as createAdminApiClient } from "@xsaas/app/clients/admin-sdk/src/index.ts";

const { api: adminApiApp } = createAdminApplication();
const { api: apiApp } = createPublicApplication();

const db = getDB();
const ORIGIN = "https://promotion-permissions.example.test";
const rewardPackage = getCatalogRegistry().document.packages.find((entry) => validateCampaignPackage({ registry: getCatalogRegistry(), reward: { packageRef: { id: entry.id, revision: entry.revision }, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 86_400 } }));
const permissionCases: PermissionCase[] = [
  { name: "anonymous", anonymous: true, scopes: [], expected: [401, 401, 401, 401, 401] },
  { name: "account without scopes", scopes: [], expected: [403, 403, 403, 403, 403] },
  { name: "customer read", scopes: ["promotion:read"], expected: [200, 403, 403, 403, 403] },
  { name: "customer write", scopes: ["promotion:write"], expected: [403, 200, 403, 403, 403] },
  { name: "customer read and write", scopes: ["promotion:read", "promotion:write"], expected: [200, 200, 403, 403, 403] },
  { name: "personal workspace credential", audience: "personal-workspace", scopes: ["billing:read"], expected: [403, 403, 403, 403, 403] },
  { name: "shared workspace credential", audience: "shared-workspace", scopes: ["billing:read"], expected: [403, 403, 403, 403, 403] },
  { name: "staff with public scopes", role: "admin", scopes: ["promotion:read", "promotion:write"], expected: [200, 200, 403, 403, 403] },
  { name: "staff read", role: "admin", scopes: ["admin:read"], expected: [403, 403, 200, 200, 403] },
  { name: "staff write", role: "admin", scopes: ["admin:write"], expected: [403, 403, 403, 403, 200] },
  { name: "staff with both surfaces", role: "admin", scopes: ["admin:read", "admin:write", "promotion:read", "promotion:write"], expected: [200, 200, 200, 200, 200] },
];

beforeEach(() => {
  switches.admissions = true;
});

test.each(permissionCases)("PB-PERM-02 registered permission matrix: $name", async (scenario) => {
  const actor = await identity({ role: scenario.role });
  const shared = scenario.audience === "shared-workspace" ? await sharedWorkspace({ userId: actor.user.id }) : undefined;
  const teamId = scenario.audience === "personal-workspace" ? actor.workspace.id : shared?.id;
  const secret = scenario.anonymous ? undefined : await key({ userId: actor.user.id, teamId, scopes: scenario.scopes });
  const client = clients({ secret });
  const terms = draftTerms();
  const before = await db.select().from(promotionCampaignTable);
  const read = await listMyPromotionRewards({ client: client.customer });
  expectDecision({ result: read, status: scenario.expected[0] });
  const claim = await claimMyPromotionCheckIn({ client: client.customer, body: { campaignId: createRandomId(), ruleKey: "daily" } });
  expectDecision({ result: claim, status: scenario.expected[1] });
  if (scenario.expected[1] === 200) {
    expect(claim.data).toEqual({ ok: false, error: { code: "not_found" } });
  }
  const list = await adminListPromotionCampaigns({ client: client.staff });
  expectDecision({ result: list, status: scenario.expected[2] });
  const preview = await adminPreviewPromotionCampaign({ client: client.staff, body: { terms } });
  expectDecision({ result: preview, status: scenario.expected[3] });
  if (scenario.expected[3] === 200) {
    expect(preview.data).toMatchObject({ ok: true, value: { terms: { name: terms.name } } });
  }
  expect(await db.select().from(promotionCampaignTable)).toEqual(before);
  const create = await adminCreatePromotionCampaign({ client: client.staff, body: { terms } });
  expectDecision({ result: create, status: scenario.expected[4] });
  const after = await db.select().from(promotionCampaignTable);
  if (scenario.expected[4] === 200) {
    const result = promotionCampaignResultSchema.parse(create.data);
    if (!result.ok) {
      throw new Error(`campaign_refused:${result.error.code}`);
    }
    expect(after).toHaveLength(before.length + 1);
    expect(after.find((row) => row.campaignId === result.value.campaignId)).toMatchObject({
      state: "draft", activeRevision: null, draft: terms,
    });
  } else {
    expect(after).toEqual(before);
  }
  expect(await db.select().from(promotionClaimTable)).toEqual([]);
  expect(await db.select().from(promotionRewardTable)).toEqual([]);
});

test.each(["verification", "personal membership"] as const)("PB-PERM-03 the same account key observes live %s and restoration", async (change) => {
  const actor = await identity({});
  const secret = await key({ userId: actor.user.id, scopes: ["promotion:read", "promotion:write"] });
  const client = clients({ secret }).customer;
  expectDecision({ result: await listMyPromotionRewards({ client }), status: 200 });
  if (change === "verification") {
    await db.update(userTable).set({ emailVerified: false }).where(eq(userTable.id, actor.user.id));
  } else {
    await db.update(teamMembershipTable).set({ isActive: 0 }).where(and(eq(teamMembershipTable.teamId, actor.workspace.id), eq(teamMembershipTable.userId, actor.user.id)));
  }
  expectDecision({ result: await listMyPromotionRewards({ client }), status: 403 });
  expectDecision({ result: await claimMyPromotionCheckIn({ client, body: { campaignId: createRandomId(), ruleKey: "daily" } }), status: 403 });
  if (change === "verification") {
    await db.update(userTable).set({ emailVerified: true, emailVerifiedAt: new Date() }).where(eq(userTable.id, actor.user.id));
  } else {
    await db.update(teamMembershipTable).set({ isActive: 1 }).where(and(eq(teamMembershipTable.teamId, actor.workspace.id), eq(teamMembershipTable.userId, actor.user.id)));
  }
  expectDecision({ result: await listMyPromotionRewards({ client }), status: 200 });
});

test("PB-PERM-03 shared membership changes leave the account's personal Promotion beneficiary unchanged", async () => {
  const actor = await identity({});
  const shared = await sharedWorkspace({ userId: actor.user.id });
  const secret = await key({ userId: actor.user.id, scopes: ["promotion:read"] });
  const client = clients({ secret }).customer;
  expectDecision({ result: await listMyPromotionRewards({ client }), status: 200 });
  await db.update(teamMembershipTable).set({ isActive: 0 }).where(and(eq(teamMembershipTable.teamId, shared.id), eq(teamMembershipTable.userId, actor.user.id)));
  expectDecision({ result: await listMyPromotionRewards({ client }), status: 200 });
});

test("PB-PERM-04 normal staff demotion revokes the existing internal key without restoring it on promotion", async () => {
  const operator = await identity({ role: "admin" });
  const staff = await identity({ role: "admin" });
  const control = clients({ secret: await key({ userId: operator.user.id, scopes: ["admin:write"] }) }).staff;
  const old = clients({ secret: await key({ userId: staff.user.id, scopes: ["admin:read"] }) }).staff;
  expectDecision({ result: await adminListPromotionCampaigns({ client: old }), status: 200 });
  expectDecision({ result: await adminSetUserRole({ client: control, path: { userId: staff.user.id }, body: { role: "user" } }), status: 200 });
  expectDecision({ result: await adminListPromotionCampaigns({ client: old }), status: 401 });
  expect(await db.select().from(apiKeyTable).where(eq(apiKeyTable.userId, staff.user.id))).toEqual([]);
  expectDecision({ result: await adminSetUserRole({ client: control, path: { userId: staff.user.id }, body: { role: "admin" } }), status: 200 });
  expectDecision({ result: await adminListPromotionCampaigns({ client: old }), status: 401 });
  const fresh = clients({ secret: await key({ userId: staff.user.id, scopes: ["admin:read"] }) }).staff;
  expectDecision({ result: await adminListPromotionCampaigns({ client: fresh }), status: 200 });
});

test("PB-PERM-05 normal suspension revokes the customer's key; unban requires a new credential", async () => {
  const operator = await identity({ role: "admin" });
  const actor = await identity({});
  const control = clients({ secret: await key({ userId: operator.user.id, scopes: ["admin:write"] }) }).staff;
  const old = clients({ secret: await key({ userId: actor.user.id, scopes: ["promotion:read"] }) }).customer;
  expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 200 });
  const decision = { path: { userId: actor.user.id }, body: { internalReason: "Isolated permission lifecycle fixture", sendEmail: false } };
  expectDecision({ result: await adminBanUser({ client: control, ...decision }), status: 200 });
  expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 401 });
  expect(await db.select().from(apiKeyTable).where(eq(apiKeyTable.userId, actor.user.id))).toEqual([]);
  expectDecision({ result: await adminUnbanUser({ client: control, ...decision }), status: 200 });
  expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 401 });
  const fresh = clients({ secret: await key({ userId: actor.user.id, scopes: ["promotion:read"] }) }).customer;
  expectDecision({ result: await listMyPromotionRewards({ client: fresh }), status: 200 });
});

test("PB-PERM-07 the same key is valid before its deadline, expires exactly at it, and stays expired after a new key is issued", async () => {
  const actor = await identity({});
  const now = Math.floor(Date.now() / 1000) * 1000;
  const expiresAt = now + 60_000;
  const clock = vi.spyOn(Date, "now").mockReturnValue(now);
  try {
    const secret = await key({ userId: actor.user.id, scopes: ["promotion:read"], expiresAt: new Date(expiresAt) });
    const old = clients({ secret }).customer;
    expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 200 });
    clock.mockReturnValue(expiresAt - 1);
    expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 200 });
    clock.mockReturnValue(expiresAt);
    expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 401 });
    clock.mockReturnValue(expiresAt + 1);
    expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 401 });
    const stored = await db.select().from(apiKeyTable).where(eq(apiKeyTable.userId, actor.user.id));
    expect(stored).toHaveLength(1);
    expect(stored[0]).toMatchObject({ expiresAt: new Date(expiresAt), revokedAt: null });
    const fresh = clients({ secret: await key({ userId: actor.user.id, scopes: ["promotion:read"] }) }).customer;
    expectDecision({ result: await listMyPromotionRewards({ client: fresh }), status: 200 });
    expectDecision({ result: await listMyPromotionRewards({ client: old }), status: 401 });
    expect(await db.select().from(promotionClaimTable)).toEqual([]);
    expect(await db.select().from(promotionRewardTable)).toEqual([]);
  } finally {
    clock.mockRestore();
  }
});

test.skipIf(!rewardPackage)("PB-PERM-06 generated clients preserve personal reward ownership and public response fields", async () => {
  if (!rewardPackage) {
    return;
  }
  const staff = await identity({ role: "admin" });
  const customer = await identity({});
  const other = await identity({});
  await sharedWorkspace({ userId: customer.user.id });
  const operator = clients({ secret: await key({ userId: staff.user.id, scopes: ["admin:read", "admin:write"] }) }).staff;
  const client = clients({ secret: await key({ userId: customer.user.id, scopes: ["promotion:read", "promotion:write"] }) }).customer;
  const observer = clients({ secret: await key({ userId: other.user.id, scopes: ["promotion:read", "promotion:write"] }) }).customer;
  const terms = draftTerms();
  terms.rules = [{ key: "redeem", kind: "redeem_package", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true,
    reward: { packageRef: { id: rewardPackage.id, revision: rewardPackage.revision }, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 86_400 } }];
  terms.limits.budgetUnits = 10;
  const created = await adminCreatePromotionCampaign({ client: operator, body: { terms } });
  expectDecision({ result: created, status: 200 });
  const campaign = promotionCampaignResultSchema.parse(created.data);
  if (!campaign.ok) {
    throw new Error(`campaign_refused:${campaign.error.code}`);
  }
  const path = { campaignId: campaign.value.campaignId };
  const published = await adminPublishPromotionCampaign({ client: operator, path, body: { expectedVersion: campaign.value.draftVersion } });
  expect(published.data).toMatchObject({ ok: true });
  expect((await adminSetPromotionCampaignState({ client: operator, path, body: { state: "active" } })).data).toMatchObject({ ok: true });
  const issued = await adminCreatePromotionCodeBatch({ client: operator, body: {
    ...path, requestKey: createRandomId(), ruleKey: "redeem", label: "Permission fixture", count: 1, batchMaximumClaims: 10, maximumClaims: 10,
    maximumUserClaims: 1, startsAt: terms.startsAt, endsAt: terms.endsAt,
  } });
  const batch = adminPromotionCodeBatchCreateResultSchema.parse(issued.data);
  if (!batch.ok) {
    throw new Error(`code_refused:${batch.error.code}`);
  }
  const command = { code: batch.value.codes[0].code, requestKey: createRandomId() };
  const redeemed = await redeemMyPromotionCode({ client, body: command });
  expectDecision({ result: redeemed, status: 200 });
  const receipt = promotionReceiptResultSchema.parse(redeemed.data);
  if (!receipt.ok) {
    throw new Error(`redemption_refused:${receipt.error.code}`);
  }
  expect(receipt.value.rewards).toHaveLength(1);
  const rewardId = receipt.value.rewards[0].rewardId;
  const rewards = await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId));
  expect(rewards).toHaveLength(1);
  expect(rewards[0]).toMatchObject({ targetUserId: customer.user.id, workspaceId: customer.workspace.id, campaignId: path.campaignId });
  const claims = await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.claimId, rewards[0].claimId));
  expect(claims).toHaveLength(1);
  expect(claims[0]).toMatchObject({ actorUserId: customer.user.id, targetUserId: customer.user.id, workspaceId: customer.workspace.id, requestKey: command.requestKey });
  const own = await listMyPromotionRewards({ client });
  expect(own.data?.items).toHaveLength(1);
  expect(own.data?.items[0]).toMatchObject({ rewardId, campaignId: path.campaignId, status: "pending" });
  expect((await listMyPromotionRewards({ client: observer })).data?.items).toEqual([]);
  expect((await adminListPromotionRewards({ client: operator, query: { targetUserId: customer.user.id } })).data?.items.map((reward) => reward.rewardId)).toEqual([rewardId]);
  expect(JSON.stringify({ receipt: redeemed.data, own: own.data })).not.toMatch(/actorUserId|targetUserId|workspaceId|requestKey|sourceId|providerIdempotencyKey|parameters/);
  switches.admissions = false;
  expect((await listMyPromotionRewards({ client })).data?.items.map((reward) => reward.rewardId)).toEqual([rewardId]);
  const refused = await redeemMyPromotionCode({ client: observer, body: { ...command, requestKey: createRandomId() } });
  expectDecision({ result: refused, status: 200 });
  expect(refused.data).toMatchObject({ ok: false, error: { code: "disabled" } });
  expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.rewardId, rewardId))).toEqual(rewards);
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.actorUserId, other.user.id))).toEqual([]);
  expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.targetUserId, other.user.id))).toEqual([]);
});

async function identity({ role = "user" }: { role?: "user" | "admin" }) {
  const [user] = await db.insert(userTable).values({ email: `${createRandomId()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(), role }).returning();
  const [workspace] = await db.insert(teamTable).values({ name: "Permission personal workspace", slug: createRandomId(), personalOwnerId: user.id }).returning();
  await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  return { user, workspace };
}

async function sharedWorkspace({ userId }: { userId: string }) {
  const [workspace] = await db.insert(teamTable).values({ name: "Permission shared workspace", slug: createRandomId() }).returning();
  await db.insert(teamMembershipTable).values({ teamId: workspace.id, userId, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  return workspace;
}

async function key({ userId, teamId, scopes, expiresAt }: { userId: string; teamId?: string; scopes: GrantedScope[]; expiresAt?: Date }) {
  const generated = await generateApiKey();
  await db.insert(apiKeyTable).values({ userId, teamId, scopes, expiresAt, name: "Permission fixture", keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 });
  return generated.secret;
}

function clients({ secret }: { secret?: string }) {
  return {
    customer: createApiClient({ baseUrl: ORIGIN, token: secret, fetch: registeredFetch }),
    staff: createAdminApiClient({ baseUrl: ORIGIN, token: secret, fetch: registeredFetch }),
  };
}

const registeredFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, init);
  const app = new URL(request.url).pathname.startsWith(ADMIN_API_BASE_PATH) ? adminApiApp : apiApp;
  const context = createExecutionContext();
  const response = await app.fetch(request, env, context);
  await waitOnExecutionContext(context);
  return response;
};

function draftTerms(): CampaignTerms {
  const now = Date.now();
  return {
    name: `Permission draft ${createRandomId()}`, startsAt: now - 1000, endsAt: now + 86_400_000,
    limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: 0 },
    rules: [{ key: "checkout", kind: "checkout_discount", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: true }],
  };
}

function expectDecision({ result, status }: { result: { response?: Response; error?: unknown }; status: number }) {
  const { response } = result;
  if (!response) {
    throw new Error("SDK transport failed without an HTTP response", { cause: result.error });
  }
  expect(response.status).toBe(status);
  if (status === 401 || status === 403) {
    expect(response.headers.get("content-type")).toContain("application/problem+json");
    expect(result.error).toMatchObject({ status, code: status === 401 ? "NOT_AUTHORIZED" : "FORBIDDEN" });
  }
}

interface PermissionCase {
  name: string;
  anonymous?: boolean;
  role?: "user" | "admin";
  audience?: "personal-workspace" | "shared-workspace";
  scopes: GrantedScope[];
  expected: [number, number, number, number, number];
}
