/** @aiPurpose Bind customer Promotion operations to the authenticated shared customer service. */
import "server-only";
import { implement } from "@orpc/server";
import { promotionCheckInResultResponse, promotionOverviewResponse, promotionReceiptResultResponse, promotionReferralResponse, promotionRewardResponse } from "@xsaas/saas-server/runtime/http/routes/promotion/promotion-response.ts";
import { promotionContract } from "@xsaas/saas-server/contracts/public/promotion.ts";
import { operationMiddleware, type OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import type { PromotionCustomerService } from "@xsaas/saas-server/modules/promotion/customer/index.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { promotionCheckInResultSchema, promotionOverviewResponseSchema, promotionReceiptResultSchema, promotionReferralPageResponseSchema, promotionRewardPageResponseSchema } from "@xsaas/saas-server/modules/api/schemas/promotion.schema.ts";

const implementation = implement(promotionContract).$context<{ operation: OperationContext; promotion: PromotionCustomerService }>().use(operationMiddleware);

/** @aiPurpose Share customer promotion reads and mutations across transports. @aiUsage Supply the shared operation context and required Promotion capability; the customer facade rechecks live ownership and native eligibility. */
export const promotionRouter = implementation.router({
  getMyPromotionOverview: implementation.getMyPromotionOverview.handler(async ({ input, context }) => {
    const response: z.output<typeof promotionOverviewResponseSchema> = promotionOverviewResponse(await context.promotion.getOverview(input.query));
    return response;
  }),
  listMyPromotionRewards: implementation.listMyPromotionRewards.handler(async ({ input, context }) => {
    const page = await context.promotion.listRewards(input.query);
    const response: z.output<typeof promotionRewardPageResponseSchema> = { ...page, items: page.items.map(promotionRewardResponse) };
    return response;
  }),
  listMyPromotionReferrals: implementation.listMyPromotionReferrals.handler(async ({ input, context }) => {
    const page = await context.promotion.listReferrals(input.query);
    const response: z.output<typeof promotionReferralPageResponseSchema> = { ...page, items: page.items.map(promotionReferralResponse) };
    return response;
  }),
  getMyPromotionCheckIn: implementation.getMyPromotionCheckIn.handler(async ({ input, context }) => {
    const response: z.output<typeof promotionCheckInResultSchema> = promotionCheckInResultResponse(await context.promotion.getCheckIn(input.params));
    return response;
  }),
  claimMyPromotionCheckIn: implementation.claimMyPromotionCheckIn.handler(async ({ input, context }) => {
    const response: z.output<typeof promotionReceiptResultSchema> = promotionReceiptResultResponse(await context.promotion.claimCheckIn(input.body));
    return response;
  }),
  redeemMyPromotionCode: implementation.redeemMyPromotionCode.handler(async ({ input, context }) => {
    const response: z.output<typeof promotionReceiptResultSchema> = promotionReceiptResultResponse(await context.promotion.redeemCode(input.body));
    return response;
  }),
});

/** @aiPurpose Mount account-scoped reads, check-ins and idempotent code redemption. @aiUsage Parent registers on the public API; operation guards run before validation. */
