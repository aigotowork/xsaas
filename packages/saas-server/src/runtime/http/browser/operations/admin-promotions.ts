/** @aiPurpose Bind browser-native Promotion commands to the existing live-authorized staff service. */
import "server-only";
import { implement } from "@orpc/server";
import { adminPromotionsBrowserContract } from "@xsaas/saas-server/contracts/browser/admin-promotions.ts";
import type { PromotionAdministration } from "@xsaas/saas-server/modules/administration/promotion/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

const implementation = implement(adminPromotionsBrowserContract).$context<{ operation: OperationContext; promotion: PromotionAdministration }>().use(operationMiddleware);

export const adminPromotionsBrowserRouter = implementation.router({
  listPromotionCampaigns: implementation.listPromotionCampaigns.handler(async ({ input, context }) => context.promotion.listCampaigns(input)),
  previewPromotionDraft: implementation.previewPromotionDraft.handler(async ({ input, context }) => context.promotion.previewDraft(input)),
  createPromotionDraft: implementation.createPromotionDraft.handler(async ({ input, context }) => context.promotion.createDraft(input)),
  updatePromotionDraft: implementation.updatePromotionDraft.handler(async ({ input, context }) => context.promotion.updateDraft(input)),
  publishPromotion: implementation.publishPromotion.handler(async ({ input, context }) => context.promotion.publish(input)),
  setPromotionState: implementation.setPromotionState.handler(async ({ input, context }) => context.promotion.setState(input)),
  listPromotionRewards: implementation.listPromotionRewards.handler(async ({ input, context }) => context.promotion.listRewards(input)),
  retryPromotionReward: implementation.retryPromotionReward.handler(async ({ input, context }) => context.promotion.retryReward(input)),
  preparePromotionResource: implementation.preparePromotionResource.handler(async ({ input, context }) => context.promotion.prepareResource(input)),
  createPromotionResource: implementation.createPromotionResource.handler(async ({ input, context }) => context.promotion.createResource(input)),
  importPromotionResource: implementation.importPromotionResource.handler(async ({ input, context }) => context.promotion.importResource(input)),
  getPromotionResource: implementation.getPromotionResource.handler(async ({ input, context }) => context.promotion.getResource(input)),
  listPromotionResources: implementation.listPromotionResources.handler(async ({ input, context }) => context.promotion.listResources(input)),
  disablePromotionResource: implementation.disablePromotionResource.handler(async ({ input, context }) => context.promotion.disableResource(input)),
  syncPromotionResource: implementation.syncPromotionResource.handler(async ({ input, context }) => context.promotion.syncResource(input)),
  recoverPromotionResource: implementation.recoverPromotionResource.handler(async ({ input, context }) => context.promotion.recoverResource(input)),
  createPromotionCodeBatch: implementation.createPromotionCodeBatch.handler(async ({ input, context }) => context.promotion.createCodeBatch(input)),
  getPromotionCodeBatch: implementation.getPromotionCodeBatch.handler(async ({ input, context }) => context.promotion.getCodeBatch(input)),
  getPromotionCode: implementation.getPromotionCode.handler(async ({ input, context }) => context.promotion.getCode(input)),
  listPromotionCodeBatches: implementation.listPromotionCodeBatches.handler(async ({ input, context }) => context.promotion.listCodeBatches(input)),
  listPromotionCodes: implementation.listPromotionCodes.handler(async ({ input, context }) => context.promotion.listCodes(input)),
  disablePromotionCodeBatch: implementation.disablePromotionCodeBatch.handler(async ({ input, context }) => context.promotion.disableCodeBatch(input)),
  disablePromotionCode: implementation.disablePromotionCode.handler(async ({ input, context }) => context.promotion.disableCode(input)),
  readPromotionResourceContext: implementation.readPromotionResourceContext.handler(async ({ input, context }) => context.promotion.readResourceContext(input)),
});
