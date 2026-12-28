/** @aiPurpose Bind staff Promotion REST and derived MCP operations to the same live-authorized UI service. */
import "server-only";
import { implement } from "@orpc/server";
import { promotionCampaignResponse, promotionFailureResponse, promotionRevisionResponse, promotionRewardResponse, promotionTermsResponse } from "@xsaas/saas-server/runtime/http/routes/promotion/promotion-response.ts";
import { adminPromotionCodeBatchResponse, adminPromotionCodeResponse, adminPromotionResourceContextResponse, adminPromotionResourceResponse, adminPromotionResourceResultResponse } from "@xsaas/saas-server/runtime/http/admin/promotion-response.ts";
import { adminPromotionContract } from "@xsaas/saas-server/contracts/admin/promotion.ts";
import type { PromotionAdministration } from "@xsaas/saas-server/modules/administration/promotion/index.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { promotionCampaignPageResponseSchema, promotionCampaignResponseSchema, promotionCampaignResultSchema, promotionRevisionResultSchema, promotionRewardPageResponseSchema, promotionRewardResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";
import type { adminPromotionPreviewResultSchema, adminPromotionResourcePageResponseSchema, adminPromotionResourceResponseSchema, adminPromotionResourceResultSchema, adminPromotionCodeBatchCreateResultSchema, adminPromotionCodeBatchPageResponseSchema, adminPromotionCodeBatchResponseSchema, adminPromotionCodeBatchResultSchema, adminPromotionCodePageResponseSchema, adminPromotionCodeResponseSchema, adminPromotionCodeResultSchema, adminPromotionResourceContextResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";



const implementation = implement(adminPromotionContract).$context<{ operation: OperationContext; promotion: PromotionAdministration }>().use(operationMiddleware);

export const adminPromotionRouter = implementation.router({
  adminGetPromotionResourceContext: implementation.adminGetPromotionResourceContext.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceContextResponseSchema> = adminPromotionResourceContextResponse(await context.promotion.readResourceContext(input.query));
    return response;
  }),
  adminCreatePromotionCodeBatch: implementation.adminCreatePromotionCodeBatch.handler(async ({ input, context }) => {
    const result = await context.promotion.createCodeBatch(input.body);
    const response: z.output<typeof adminPromotionCodeBatchCreateResultSchema> = result.ok ? { ok: true, value: { batch: adminPromotionCodeBatchResponse(result.value.batch), codes: result.value.codes.map(adminPromotionCodeResponse) } } : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminListPromotionCodeBatches: implementation.adminListPromotionCodeBatches.handler(async ({ input, context }) => {
    const { campaignId, requestKey, ...pageInput } = input.query;
    const page = await context.promotion.listCodeBatches({ campaignId, requestKey, page: pageInput });
    const response: z.output<typeof adminPromotionCodeBatchPageResponseSchema> = { ...page, items: page.items.map(adminPromotionCodeBatchResponse) };
    return response;
  }),
  adminGetPromotionCodeBatch: implementation.adminGetPromotionCodeBatch.handler(async ({ input, context }) => {
    const batch = await context.promotion.getCodeBatch(input.params);
    const response: z.output<typeof adminPromotionCodeBatchResponseSchema> | null = batch ? adminPromotionCodeBatchResponse(batch) : null;
    return response;
  }),
  adminDisablePromotionCodeBatch: implementation.adminDisablePromotionCodeBatch.handler(async ({ input, context }) => {
    const result = await context.promotion.disableCodeBatch(input.params);
    const response: z.output<typeof adminPromotionCodeBatchResultSchema> = result.ok ? { ok: true, value: adminPromotionCodeBatchResponse(result.value) } : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminListPromotionCodes: implementation.adminListPromotionCodes.handler(async ({ input, context }) => {
    const { campaignId, batchId, ...pageInput } = input.query;
    const page = await context.promotion.listCodes({ campaignId, batchId, page: pageInput });
    const response: z.output<typeof adminPromotionCodePageResponseSchema> = { ...page, items: page.items.map(adminPromotionCodeResponse) };
    return response;
  }),
  adminGetPromotionCode: implementation.adminGetPromotionCode.handler(async ({ input, context }) => {
    const code = await context.promotion.getCode(input.params);
    const response: z.output<typeof adminPromotionCodeResponseSchema> | null = code ? adminPromotionCodeResponse(code) : null;
    return response;
  }),
  adminDisablePromotionCode: implementation.adminDisablePromotionCode.handler(async ({ input, context }) => {
    const result = await context.promotion.disableCode(input.params);
    const response: z.output<typeof adminPromotionCodeResultSchema> = result.ok ? { ok: true, value: adminPromotionCodeResponse(result.value) } : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminPreviewPromotionCampaign: implementation.adminPreviewPromotionCampaign.handler(async ({ input, context }) => {
    const result = await context.promotion.previewDraft(input.body);
    const response: z.output<typeof adminPromotionPreviewResultSchema> = result.ok ? { ok: true, value: { terms: promotionTermsResponse(result.value.terms) } } : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminListPromotionCampaigns: implementation.adminListPromotionCampaigns.handler(async ({ input, context }) => {
    const page = await context.promotion.listCampaigns({ page: input.query });
    const response: z.output<typeof promotionCampaignPageResponseSchema> = { ...page, items: page.items.map(promotionCampaignResponse) };
    return response;
  }),
  adminGetPromotionCampaign: implementation.adminGetPromotionCampaign.handler(async ({ input, context }) => {
    const campaign = await context.promotion.getCampaign(input.params);
    const response: z.output<typeof promotionCampaignResponseSchema> | null = campaign ? promotionCampaignResponse(campaign) : null;
    return response;
  }),
  adminCreatePromotionCampaign: implementation.adminCreatePromotionCampaign.handler(async ({ input, context }) => {
    const result = await context.promotion.createDraft(input.body);
    const response: z.output<typeof promotionCampaignResultSchema> = result.ok
      ? { ok: true, value: promotionCampaignResponse(result.value) }
      : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminUpdatePromotionCampaign: implementation.adminUpdatePromotionCampaign.handler(async ({ input, context }) => {
    const result = await context.promotion.updateDraft({ ...input.body, ...input.params });
    const response: z.output<typeof promotionCampaignResultSchema> = result.ok
      ? { ok: true, value: promotionCampaignResponse(result.value) }
      : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminPublishPromotionCampaign: implementation.adminPublishPromotionCampaign.handler(async ({ input, context }) => {
    const result = await context.promotion.publish({ ...input.body, ...input.params });
    const response: z.output<typeof promotionRevisionResultSchema> = result.ok
      ? { ok: true, value: promotionRevisionResponse(result.value) }
      : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminSetPromotionCampaignState: implementation.adminSetPromotionCampaignState.handler(async ({ input, context }) => {
    const result = await context.promotion.setState({ ...input.body, ...input.params });
    const response: z.output<typeof promotionCampaignResultSchema> = result.ok
      ? { ok: true, value: promotionCampaignResponse(result.value) }
      : { ok: false, error: promotionFailureResponse(result.error) };
    return response;
  }),
  adminListPromotionRewards: implementation.adminListPromotionRewards.handler(async ({ input, context }) => {
    const { targetUserId, campaignId, ...pageInput } = input.query;
    const page = await context.promotion.listRewards({ targetUserId, campaignId, page: pageInput });
    const response: z.output<typeof promotionRewardPageResponseSchema> = { ...page, items: page.items.map(promotionRewardResponse) };
    return response;
  }),
  adminRetryPromotionReward: implementation.adminRetryPromotionReward.handler(async ({ input, context }) => {
    const reward = await context.promotion.retryReward(input.params);
    const response: z.output<typeof promotionRewardResponseSchema> | null = reward ? promotionRewardResponse(reward) : null;
    return response;
  }),
  adminListPromotionResources: implementation.adminListPromotionResources.handler(async ({ input, context }) => {
    const { accountId, mode, status, ...pageInput } = input.query;
    const page = await context.promotion.listResources({ scope: accountId && mode ? { provider: "stripe", accountId, mode } : undefined, status, page: pageInput });
    const response: z.output<typeof adminPromotionResourcePageResponseSchema> = { ...page, items: page.items.map(adminPromotionResourceResponse) };
    return response;
  }),
  adminGetPromotionResource: implementation.adminGetPromotionResource.handler(async ({ input, context }) => {
    const resource = await context.promotion.getResource(input.params);
    const response: z.output<typeof adminPromotionResourceResponseSchema> | null = resource ? adminPromotionResourceResponse(resource) : null;
    return response;
  }),
  adminPreparePromotionResource: implementation.adminPreparePromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.prepareResource(input.body));
    return response;
  }),
  adminCreatePromotionResource: implementation.adminCreatePromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.createResource(input.body));
    return response;
  }),
  adminImportPromotionResource: implementation.adminImportPromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.importResource(input.body));
    return response;
  }),
  adminDisablePromotionResource: implementation.adminDisablePromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.disableResource(input.params));
    return response;
  }),
  adminSyncPromotionResource: implementation.adminSyncPromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.syncResource(input.params));
    return response;
  }),
  adminRecoverPromotionResource: implementation.adminRecoverPromotionResource.handler(async ({ input, context }) => {
    const response: z.output<typeof adminPromotionResourceResultSchema> = adminPromotionResourceResultResponse(await context.promotion.recoverResource(input.params));
    return response;
  }),
});

