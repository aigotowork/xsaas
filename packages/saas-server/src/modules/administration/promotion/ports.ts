/** @aiPurpose Supply live admin authorization and lazy native capabilities without framework lookup. */
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/index.ts";
import type { PromotionCampaignsService } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { PromotionRewardsService } from "@xsaas/saas-server/modules/promotion/rewards/contracts.ts";
import type { PromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";
import type { DiscountResourcesService, DiscountResourcesContext } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export interface PromotionAdminDependencies {
  actorId: string;
  identity: Pick<AdminIdentity, "isLiveAdmin">;
  campaigns: Pick<PromotionCampaignsService, "list" | "get" | "previewDraft" | "createDraft" | "updateDraft" | "publish" | "setState">;
  rewards: () => Pick<PromotionRewardsService, "list" | "retry">;
  codes: () => Pick<PromotionCodesService, "createBatch" | "getBatch" | "getCode" | "listBatches" | "listCodes" | "disableBatch" | "disableCode">;
  resources: () => Promise<DiscountResourcesService>;
  resourceStore: () => Pick<DiscountResourcesRepo, "get" | "list">;
  resourceContext: (input: { couponCursor?: string; couponLimit?: number }) => Promise<DiscountResourcesContext>;
}
