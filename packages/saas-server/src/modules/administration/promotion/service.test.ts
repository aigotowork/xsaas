/** @aiPurpose Verify live staff authorization and original-operation delegation across Promotion domains. */
import { beforeEach, expect, test, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  live: vi.fn(),
  campaigns: { list: vi.fn(), get: vi.fn(), previewDraft: vi.fn(), createDraft: vi.fn(), updateDraft: vi.fn(), publish: vi.fn(), setState: vi.fn() },
  rewards: { list: vi.fn(), retry: vi.fn() },
  codes: { createBatch: vi.fn(), getBatch: vi.fn(), getCode: vi.fn(), listBatches: vi.fn(), listCodes: vi.fn(), disableBatch: vi.fn(), disableCode: vi.fn() },
  provider: { prepare: vi.fn(), create: vi.fn(), import: vi.fn(), disable: vi.fn(), sync: vi.fn(), recover: vi.fn() },
  store: { get: vi.fn(), list: vi.fn() },
  runtime: vi.fn(),
  context: vi.fn(),
}));
vi.mock("server-only", () => ({}));
import { createPromotionAdminService } from "./service";
import { adminPromotionCreateSchema, adminPromotionCodeBatchCreateSchema, adminPromotionResourcePrepareSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.live.mockResolvedValue(true);
  mocks.runtime.mockResolvedValue(mocks.provider);
});

test("demoted staff cannot reach domain queries, original recovery or provider runtime", async () => {
  mocks.live.mockResolvedValue(false);
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "demoted-staff" });
  const attempts = [service.listCampaigns({}), service.getCampaign({ campaignId: "campaign" }), service.publish({ campaignId: "campaign", expectedVersion: 1 }),
    service.setState({ campaignId: "campaign", state: "paused" }), service.listRewards({}), service.retryReward({ rewardId: "original-reward" }),
    service.listCodeBatches({}), service.listCodes({}), service.getCode({ codeId: "code" }), service.getCodeBatch({ batchId: "batch" }),
    service.disableCode({ codeId: "code" }), service.disableCodeBatch({ batchId: "batch" }),
    service.getResource({ operationId: "original-operation" }), service.listResources({}), service.syncResource({ operationId: "original-operation" }),
    service.recoverResource({ operationId: "original-operation" }), service.disableResource({ operationId: "original-operation" }), service.readResourceContext({})];
  const results = await Promise.allSettled(attempts);
  expect(results.every((result) => result.status === "rejected" && result.reason.code === "FORBIDDEN")).toBe(true);
  expect(mocks.live).toHaveBeenCalledWith({ userId: "demoted-staff" });
  for (const domain of [mocks.campaigns, mocks.rewards, mocks.codes, mocks.provider, mocks.store]) {
    for (const operation of Object.values(domain)) {
      expect(operation).not.toHaveBeenCalled();
    }
  }
  expect(mocks.runtime).not.toHaveBeenCalled();
  expect(mocks.context).not.toHaveBeenCalled();
});

test("staff context preserves native verified scope and native continuation", async () => {
  const context = { scope: { provider: "stripe", accountId: "verified-account", mode: "test" }, products: [], coupons: { items: [], nextCursor: "next" } };
  mocks.context.mockResolvedValue(context);
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "staff" });
  await expect(service.readResourceContext({ couponCursor: "previous", couponLimit: 25 })).resolves.toEqual(context);
  expect(mocks.context).toHaveBeenCalledWith({ couponCursor: "previous", couponLimit: 25 });
  expect(mocks.runtime).not.toHaveBeenCalled();
});

test("resource history remains available without opening the Stripe runtime", async () => {
  mocks.runtime.mockRejectedValue(new Error("Stripe disabled"));
  const record = { operationId: "history", status: "unknown" };
  mocks.store.get.mockResolvedValue(record);
  mocks.store.list.mockResolvedValue({ items: [record], nextCursor: null });
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "staff" });
  await expect(service.getResource({ operationId: "history" })).resolves.toEqual(record);
  await expect(service.listResources({ status: "unknown" })).resolves.toEqual({ items: [record], nextCursor: null });
  expect(mocks.runtime).not.toHaveBeenCalled();
});

test("retry and provider recovery preserve original identities and actual result states", async () => {
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "staff" });
  const reward = { rewardId: "original-reward", status: "blocked" };
  const resource = { ok: true, value: { operationId: "original-operation", status: "unknown" } };
  mocks.rewards.retry.mockResolvedValue(reward);
  mocks.provider.recover.mockResolvedValue(resource);
  await expect(service.retryReward({ rewardId: "original-reward" })).resolves.toEqual(reward);
  await expect(service.recoverResource({ operationId: "original-operation" })).resolves.toEqual(resource);
  expect(mocks.rewards.retry).toHaveBeenCalledWith({ rewardId: "original-reward" });
  expect(mocks.provider.recover).toHaveBeenCalledWith({ operationId: "original-operation" });
});

test("domain refusals remain refusals and trusted clocks are not accepted by staff schemas", async () => {
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "staff" });
  const refusal = { ok: false, error: { code: "revision_conflict" } };
  mocks.campaigns.publish.mockResolvedValue(refusal);
  await expect(service.publish({ campaignId: "campaign", expectedVersion: 4 })).resolves.toEqual(refusal);
  expect(mocks.campaigns.publish).toHaveBeenCalledWith({ campaignId: "campaign", expectedVersion: 4 });
  expect(adminPromotionCreateSchema.shape).not.toHaveProperty("now");
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ now: 1 }).success).toBe(false);
  expect(adminPromotionResourcePrepareSchema.safeParse({ actorId: "browser-staff" }).success).toBe(false);
});

const issuanceCommand = { requestKey: "Original-Key ", campaignId: "campaign", ruleKey: "redeem", label: " Original ", count: 100,
  batchMaximumClaims: 100, maximumClaims: 1, maximumUserClaims: 1, startsAt: 1000, endsAt: 2000 };

test("create and exact-key read bind the live facade actor and canonical original body", async () => {
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "trusted-staff" });
  const original = { ok: true, value: { batch: { batchId: "original", disabledAt: 2001 }, codes: [] } };
  mocks.codes.createBatch.mockResolvedValue(original);
  await expect(service.createCodeBatch(issuanceCommand)).resolves.toEqual(original);
  expect(mocks.codes.createBatch).toHaveBeenCalledWith({ actorUserId: "trusted-staff", command: { ...issuanceCommand, label: "Original" } });
  await service.listCodeBatches({ campaignId: "campaign", requestKey: "Original-Key " });
  expect(mocks.codes.listBatches).toHaveBeenLastCalledWith({ campaignId: "campaign", page: undefined, issuance: { actorUserId: "trusted-staff", requestKey: "Original-Key " } });
  await service.listCodeBatches({ page: { cursor: "native-cursor", limit: 25 } });
  expect(mocks.codes.listBatches).toHaveBeenLastCalledWith({ campaignId: undefined, page: { cursor: "native-cursor", limit: 25 }, issuance: undefined });
  expect(mocks.live).toHaveBeenCalledTimes(3);
});

test("live demotion blocks first issuance, same-key replay and exact lookup before native access", async () => {
  const service = createPromotionAdminService({ identity: { isLiveAdmin: mocks.live }, campaigns: mocks.campaigns, rewards: () => mocks.rewards, codes: () => mocks.codes, resources: mocks.runtime, resourceStore: () => mocks.store, resourceContext: mocks.context,  actorId: "staff" });
  await service.createCodeBatch(issuanceCommand);
  mocks.codes.createBatch.mockClear();
  mocks.live.mockResolvedValue(false);
  for (const attempt of [service.createCodeBatch(issuanceCommand), service.listCodeBatches({ requestKey: issuanceCommand.requestKey })]) {
    await expect(attempt).rejects.toMatchObject({ code: "FORBIDDEN" });
  }
  expect(mocks.codes.createBatch).not.toHaveBeenCalled();
  expect(mocks.codes.listBatches).not.toHaveBeenCalled();
});
