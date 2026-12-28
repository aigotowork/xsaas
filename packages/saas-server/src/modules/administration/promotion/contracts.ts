import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { adminPromotionCodeBatchCreateSchema, adminPromotionCodeBatchListSchema, adminPromotionCreateSchema, adminPromotionUpdateSchema, adminPromotionPublishSchema, adminPromotionStateSchema, adminPromotionGetSchema, adminPromotionListSchema, adminPromotionPreviewSchema, adminPromotionRewardsListSchema, adminPromotionRewardRetrySchema, adminPromotionResourcePrepareSchema, adminPromotionResourceImportSchema, adminPromotionResourceOperationSchema, adminPromotionResourceListSchema, adminPromotionCodeBatchGetSchema, adminPromotionCodeGetSchema, adminPromotionCodeListSchema, adminPromotionResourceContextSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";


import type { PromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { PromotionRewardsService } from "@xsaas/saas-server/modules/promotion/rewards/contracts.ts";
import type { PromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import type { DiscountResourcesService, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";

/** @aiPurpose Staff operations recheck live identity before reads, issuance replay or provider construction. */
export interface PromotionAdministration {
  listCampaigns(input: z.output<typeof adminPromotionListSchema>): ReturnType<PromotionCampaignsService["list"]>;
  getCampaign(input: z.output<typeof adminPromotionGetSchema>): ReturnType<PromotionCampaignsService["get"]>;
  previewDraft(input: z.output<typeof adminPromotionPreviewSchema>): ReturnType<PromotionCampaignsService["previewDraft"]>;
  createDraft(input: z.output<typeof adminPromotionCreateSchema>): ReturnType<PromotionCampaignsService["createDraft"]>;
  updateDraft(input: z.output<typeof adminPromotionUpdateSchema>): ReturnType<PromotionCampaignsService["updateDraft"]>;
  publish(input: z.output<typeof adminPromotionPublishSchema>): ReturnType<PromotionCampaignsService["publish"]>;
  setState(input: z.output<typeof adminPromotionStateSchema>): ReturnType<PromotionCampaignsService["setState"]>;
  listRewards(input: z.output<typeof adminPromotionRewardsListSchema>): ReturnType<PromotionRewardsService["list"]>;
  retryReward(input: z.output<typeof adminPromotionRewardRetrySchema>): ReturnType<PromotionRewardsService["retry"]>;
  prepareResource(input: z.output<typeof adminPromotionResourcePrepareSchema>): ReturnType<DiscountResourcesService["prepare"]>;
  createResource(input: z.output<typeof adminPromotionResourcePrepareSchema>): ReturnType<DiscountResourcesService["create"]>;
  importResource(input: z.output<typeof adminPromotionResourceImportSchema>): ReturnType<DiscountResourcesService["import"]>;
  getResource(input: z.output<typeof adminPromotionResourceOperationSchema>): ReturnType<DiscountResourcesService["get"]>;
  listResources(input: z.output<typeof adminPromotionResourceListSchema>): ReturnType<DiscountResourcesService["list"]>;
  disableResource(input: z.output<typeof adminPromotionResourceOperationSchema>): ReturnType<DiscountResourcesService["disable"]>;
  syncResource(input: z.output<typeof adminPromotionResourceOperationSchema>): ReturnType<DiscountResourcesService["sync"]>;
  recoverResource(input: z.output<typeof adminPromotionResourceOperationSchema>): ReturnType<DiscountResourcesService["recover"]>;
  readResourceContext(input: z.output<typeof adminPromotionResourceContextSchema>): Promise<DiscountResourcesContext>;
  createCodeBatch(input: z.output<typeof adminPromotionCodeBatchCreateSchema>): ReturnType<PromotionCodesService["createBatch"]>;
  getCodeBatch(input: z.output<typeof adminPromotionCodeBatchGetSchema>): ReturnType<PromotionCodesService["getBatch"]>;
  getCode(input: z.output<typeof adminPromotionCodeGetSchema>): ReturnType<PromotionCodesService["getCode"]>;
  listCodeBatches(input: z.output<typeof adminPromotionCodeBatchListSchema>): ReturnType<PromotionCodesService["listBatches"]>;
  listCodes(input: z.output<typeof adminPromotionCodeListSchema>): ReturnType<PromotionCodesService["listCodes"]>;
  disableCodeBatch(input: z.output<typeof adminPromotionCodeBatchGetSchema>): ReturnType<PromotionCodesService["disableBatch"]>;
  disableCode(input: z.output<typeof adminPromotionCodeGetSchema>): ReturnType<PromotionCodesService["disableCode"]>;
}
