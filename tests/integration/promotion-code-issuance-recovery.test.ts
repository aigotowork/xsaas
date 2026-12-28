/// <reference types="@cloudflare/vitest-plugin/types" />
/** @aiPurpose Verify committed issuance recovery through generated admin SDK, registered guards and real D1. */

import { env } from "cloudflare:workers";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { eq } from "drizzle-orm";
import { beforeEach, expect, test, vi } from "vitest";

const switches = vi.hoisted(() => ({ admissions: true }));
vi.mock("@xsaas/app/config/flags.ts", async (importOriginal) => ({ ...(await importOriginal<typeof import("@xsaas/app/config/flags.ts")>()), isBillingEnabled: () => false }));
vi.mock("@xsaas/app/config/server.ts", async (importOriginal) => {
  const original = await importOriginal<typeof import("@xsaas/app/config/server.ts")>();
  return { ...original, getServerConfig: () => {
    const config = original.getServerConfig();
    return { ...config, switches: { ...config.switches, promotionAdmissions: switches.admissions } };
  } };
});

import { createAdminApplication } from "@xsaas/saas-server/composition/admin.ts";
import { ADMIN_API_BASE_PATH } from "@xsaas/app/config/constants.ts";
import { SYSTEM_ROLES_ENUM } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { promotionClaimTable, promotionCodeBatchTable, promotionCodeTable, promotionRewardTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { apiKeyTable, teamMembershipTable, teamTable, userTable } from "@xsaas/app/db/schema.ts";
import type { GrantedScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { getCatalogRegistry } from "@xsaas/saas-server/modules/billing/catalog/index.ts";
import { validateCampaignPackage } from "@xsaas/saas-server/modules/promotion/campaigns/catalog.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import { adminPromotionCodeBatchCreateResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";
import { promotionCampaignResultSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import { generateApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { adminCreatePromotionCampaign, adminCreatePromotionCodeBatch, adminDisablePromotionCode, adminDisablePromotionCodeBatch, adminListPromotionCodeBatches, adminListPromotionCodes, adminPublishPromotionCampaign, adminSetPromotionCampaignState, createApiClient } from "@xsaas/app/clients/admin-sdk/src/index.ts";

const { api: adminApiApp } = createAdminApplication();

const db = getDB();
const ORIGIN = "https://promotion-issuance.example.test";
const rewardPackage = getCatalogRegistry().document.packages.find((entry) => validateCampaignPackage({ registry: getCatalogRegistry(), reward: { packageRef: { id: entry.id, revision: entry.revision }, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 86_400 } }));
beforeEach(() => { switches.admissions = true; });

test.skipIf(!rewardPackage)("PB-ISSUE-01: lost committed SDK response recovers all 100 original codes and current disable markers", async () => {
  const staff = await identity({});
  const client = sdk(staff.secret);
  const terms = campaignTerms();
  const draft = promotionCampaignResultSchema.parse((await adminCreatePromotionCampaign({ client, body: { terms }, throwOnError: true })).data);
  if (!draft.ok) {
    throw new Error(`campaign_refused:${draft.error.code}`);
  }
  const path = { campaignId: draft.value.campaignId };
  expect((await adminPublishPromotionCampaign({ client, path, body: { expectedVersion: draft.value.draftVersion }, throwOnError: true })).data).toMatchObject({ ok: true });
  expect((await adminSetPromotionCampaignState({ client, path, body: { state: "active" }, throwOnError: true })).data).toMatchObject({ ok: true });
  const command = { ...path, requestKey: `Original-${createRandomId()} `, ruleKey: "redeem", label: " Original SDK issuance ", count: 100,
    batchMaximumClaims: 100, maximumClaims: 1, maximumUserClaims: 1, startsAt: terms.startsAt, endsAt: terms.endsAt };
  let committed: z.output<typeof adminPromotionCodeBatchCreateResultSchema> | undefined;
  let posts = 0;
  const lost = createApiClient({ baseUrl: ORIGIN, token: staff.secret, fetch: async (input, init) => {
    const request = new Request(input, init);
    const response = await registeredFetch(request);
    if (request.method === "POST" && new URL(request.url).pathname === `${ADMIN_API_BASE_PATH}/promotions/code-batches`) {
      posts++;
      committed = adminPromotionCodeBatchCreateResultSchema.parse(await response.clone().json());
      expect(committed).toMatchObject({ ok: true });
      throw new Error("fixture_response_lost_after_registered_commit");
    }
    return response;
  } });
  await expect(adminCreatePromotionCodeBatch({ client: lost, body: command, throwOnError: true })).rejects.toThrow();
  expect(posts).toBe(1);
  if (!committed?.ok) {
    throw new Error("committed_original_receipt_missing");
  }
  const original = committed.value;
  expect(original.codes).toHaveLength(100);
  const stored = await db.select().from(promotionCodeBatchTable);
  expect(stored).toHaveLength(1);
  expect(stored[0]).toMatchObject({ batchId: original.batch.batchId, issuanceActorUserId: staff.user.id, issuanceRequestKey: command.requestKey });
  expect((await db.select().from(promotionCodeTable)).map((entry) => entry.codeId).sort()).toEqual(original.codes.map((entry) => entry.codeId).sort());
  const query = { requestKey: command.requestKey, limit: 100 };
  expect((await adminListPromotionCodeBatches({ client, query, throwOnError: true })).data).toEqual({ items: [original.batch], nextCursor: null });
  expect((await adminListPromotionCodes({ client, query: { batchId: original.batch.batchId, limit: 100 }, throwOnError: true })).data).toEqual({ items: original.codes, nextCursor: null });
  expect((await adminCreatePromotionCodeBatch({ client, body: command, throwOnError: true })).data).toEqual(committed);
  expect((await adminCreatePromotionCodeBatch({ client, body: { ...command, label: "changed terms" }, throwOnError: true })).data).toMatchObject({ ok: false, error: { code: "request_conflict" } });
  const other = await identity({});
  const otherClient = sdk(other.secret);
  expect((await adminListPromotionCodeBatches({ client: otherClient, query, throwOnError: true })).data).toEqual({ items: [], nextCursor: null });
  const independent = adminPromotionCodeBatchCreateResultSchema.parse((await adminCreatePromotionCodeBatch({ client: otherClient, body: command, throwOnError: true })).data);
  expect(independent).toMatchObject({ ok: true });
  if (independent.ok) {
    expect(independent.value.batch.batchId).not.toBe(original.batch.batchId);
  }
  const caseQuery = { ...query, requestKey: command.requestKey.toLowerCase() };
  expect((await adminListPromotionCodeBatches({ client, query: caseQuery, throwOnError: true })).data?.items).toEqual([]);
  expect((await adminDisablePromotionCode({ client, path: { codeId: original.codes[0].codeId }, throwOnError: true })).data).toMatchObject({ ok: true });
  expect((await adminDisablePromotionCodeBatch({ client, path: { batchId: original.batch.batchId }, throwOnError: true })).data).toMatchObject({ ok: true });
  expect((await adminSetPromotionCampaignState({ client, path, body: { state: "ended" }, throwOnError: true })).data).toMatchObject({ ok: true });
  switches.admissions = false;
  const replay = adminPromotionCodeBatchCreateResultSchema.parse((await adminCreatePromotionCodeBatch({ client, body: command, throwOnError: true })).data);
  if (!replay.ok) {
    throw new Error(`replay_refused:${replay.error.code}`);
  }
  expect(replay.value.batch).toEqual({ ...original.batch, disabledAt: expect.any(String) });
  expect(replay.value.codes).toEqual(original.codes.map((entry, index) => ({ ...entry, disabledAt: index === 0 ? expect.any(String) : null })));
  expect((await adminListPromotionCodeBatches({ client, query, throwOnError: true })).data).toEqual({ items: [replay.value.batch], nextCursor: null });
  expect((await adminListPromotionCodes({ client, query: { batchId: original.batch.batchId, limit: 100 }, throwOnError: true })).data).toEqual({ items: replay.value.codes, nextCursor: null });
  expect(await db.select().from(promotionCodeBatchTable)).toHaveLength(2);
  expect(await db.select().from(promotionCodeTable)).toHaveLength(200);
  expect(await db.select().from(promotionClaimTable)).toEqual([]);
  expect(await db.select().from(promotionRewardTable)).toEqual([]);
  await db.update(userTable).set({ role: "user" }).where(eq(userTable.id, staff.user.id));
  expect((await adminCreatePromotionCodeBatch({ client, body: command })).response?.status).toBe(403);
  expect((await adminListPromotionCodeBatches({ client, query })).response?.status).toBe(403);
  await db.update(userTable).set({ role: "admin" }).where(eq(userTable.id, staff.user.id));
  await db.delete(apiKeyTable).where(eq(apiKeyTable.keyHash, staff.keyHash));
  expect((await adminCreatePromotionCodeBatch({ client, body: command })).response?.status).toBe(401);
  expect((await adminListPromotionCodeBatches({ client, query })).response?.status).toBe(401);
  expect(await db.select().from(promotionCodeBatchTable)).toHaveLength(2);
});


test.skipIf(!rewardPackage)("PB-ISSUE-07: a lost refusal followed by exact refusal permits a corrected same-key proposal only", async () => {
  const staff = await identity({});
  const client = sdk(staff.secret);
  const terms = campaignTerms();
  const created = promotionCampaignResultSchema.parse((await adminCreatePromotionCampaign({ client, body: { terms }, throwOnError: true })).data);
  if (!created.ok) {
    throw new Error("campaign_refused");
  }
  const path = { campaignId: created.value.campaignId };
  expect((await adminPublishPromotionCampaign({ client, path, body: { expectedVersion: created.value.draftVersion }, throwOnError: true })).data).toMatchObject({ ok: true });
  const original = { ...path, requestKey: `corrected-${createRandomId()}`, ruleKey: "missing-rule", label: "Original refused proposal", count: 1,
    batchMaximumClaims: 1, maximumClaims: 1, maximumUserClaims: 1, startsAt: terms.startsAt, endsAt: terms.endsAt };
  const lost = createApiClient({ baseUrl: ORIGIN, token: staff.secret, fetch: async (input, init) => {
    const response = await registeredFetch(input, init);
    expect(adminPromotionCodeBatchCreateResultSchema.parse(await response.clone().json())).toEqual({ ok: false, error: { code: "not_eligible" } });
    throw new Error("fixture_lost_exact_refusal");
  } });
  await expect(adminCreatePromotionCodeBatch({ client: lost, body: original, throwOnError: true })).rejects.toThrow();
  expect(await db.select().from(promotionCodeBatchTable).where(eq(promotionCodeBatchTable.campaignId, path.campaignId))).toEqual([]);
  expect((await adminCreatePromotionCodeBatch({ client, body: original, throwOnError: true })).data).toEqual({ ok: false, error: { code: "not_eligible" } });
  const corrected = { ...original, ruleKey: "redeem", label: "Explicit corrected proposal" };
  const result = adminPromotionCodeBatchCreateResultSchema.parse((await adminCreatePromotionCodeBatch({ client, body: corrected, throwOnError: true })).data);
  if (!result.ok) {
    throw new Error("same_key_correction_refused");
  }
  expect(result.value.batch).toMatchObject({ ruleKey: corrected.ruleKey, label: corrected.label, count: 1 });
  expect((await adminCreatePromotionCodeBatch({ client, body: original, throwOnError: true })).data).toEqual({ ok: false, error: { code: "request_conflict" } });
  expect((await adminCreatePromotionCodeBatch({ client, body: corrected, throwOnError: true })).data).toEqual(result);
  const query = { requestKey: original.requestKey, limit: 100 };
  expect((await adminListPromotionCodeBatches({ client, query, throwOnError: true })).data).toEqual({ items: [result.value.batch], nextCursor: null });
  expect(await db.select().from(promotionCodeBatchTable).where(eq(promotionCodeBatchTable.campaignId, path.campaignId))).toHaveLength(1);
  expect(await db.select().from(promotionCodeTable).where(eq(promotionCodeTable.campaignId, path.campaignId))).toHaveLength(1);
  expect(await db.select().from(promotionClaimTable).where(eq(promotionClaimTable.campaignId, path.campaignId))).toEqual([]);
  expect(await db.select().from(promotionRewardTable).where(eq(promotionRewardTable.campaignId, path.campaignId))).toEqual([]);
});

test.each([
  { name: "staff read", scopes: ["admin:read"], role: "admin", workspace: false, read: 200, write: 403 },
  { name: "staff write", scopes: ["admin:write"], role: "admin", workspace: false, read: 403, write: 200 },
  { name: "staff public scopes", scopes: ["promotion:read", "promotion:write"], role: "admin", workspace: false, read: 403, write: 403 },
  { name: "non-staff", scopes: ["admin:read", "admin:write"], role: "user", workspace: false, read: 403, write: 403 },
  { name: "workspace credential", scopes: ["admin:read", "admin:write"], role: "admin", workspace: true, read: 403, write: 403 },
] satisfies PermissionCase[])("PB-ISSUE-02: $name never treats a request key as authority", async ({ scopes, role, workspace, read, write }) => {
  const actor = await identity({ scopes, role, workspace });
  const client = sdk(actor.secret);
  const batchesBefore = await db.select().from(promotionCodeBatchTable);
  const codesBefore = await db.select().from(promotionCodeTable);
  const command = { requestKey: "original-key", campaignId: "missing", ruleKey: "redeem", label: "Permission check", count: 1,
    batchMaximumClaims: 1, maximumClaims: 1, maximumUserClaims: 1, startsAt: Date.now(), endsAt: Date.now() + 1000 };
  const query = { requestKey: command.requestKey, limit: 100 };
  expect((await adminListPromotionCodeBatches({ client, query })).response?.status).toBe(read);
  const result = await adminCreatePromotionCodeBatch({ client, body: command });
  expect(result.response?.status).toBe(write);
  if (write === 200) {
    expect(result.data).toMatchObject({ ok: false });
  }
  expect(await db.select().from(promotionCodeBatchTable)).toEqual(batchesBefore);
  expect(await db.select().from(promotionCodeTable)).toEqual(codesBefore);
});

function sdk(secret: string) {
  return createApiClient({ baseUrl: ORIGIN, token: secret, fetch: registeredFetch });
}

const registeredFetch: typeof fetch = async (input, init) => {
  const context = createExecutionContext();
  const response = await adminApiApp.fetch(new Request(input, init), env, context);
  await waitOnExecutionContext(context);
  return response;
};

async function identity({ scopes = ["admin:read", "admin:write"], role = "admin", workspace = false }: {
  scopes?: GrantedScope[]; role?: "admin" | "user"; workspace?: boolean;
}) {
  const [user] = await db.insert(userTable).values({ email: `${createRandomId()}@example.test`, emailVerified: true, emailVerifiedAt: new Date(), role }).returning();
  const [team] = await db.insert(teamTable).values({ name: "Issuance recovery fixture", slug: createRandomId(), personalOwnerId: user.id }).returning();
  await db.insert(teamMembershipTable).values({ teamId: team.id, userId: user.id, roleId: SYSTEM_ROLES_ENUM.OWNER, isSystemRole: 1, isActive: 1 });
  const generated = await generateApiKey();
  await db.insert(apiKeyTable).values({ userId: user.id, teamId: workspace ? team.id : undefined, scopes, name: "Issuance recovery fixture",
    keyHash: generated.hash, keyPrefix: generated.prefix, last4: generated.last4 });
  return { user, team, secret: generated.secret, keyHash: generated.hash };
}

function campaignTerms(): CampaignTerms {
  if (!rewardPackage) {
    throw new Error("explicit_package_missing");
  }
  const now = Date.now();
  return { name: `SDK issuance ${createRandomId()}`, startsAt: now - 1000, endsAt: now + 86_400_000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
    rules: [{ key: "redeem", kind: "redeem_package", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false,
      reward: { packageRef: { id: rewardPackage.id, revision: rewardPackage.revision }, quantity: 1, budgetUnits: 1, delaySeconds: 0, validitySeconds: 86_400 } }] };
}

interface PermissionCase { name: string; scopes: GrantedScope[]; role: "admin" | "user"; workspace: boolean; read: number; write: number }
