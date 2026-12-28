/** @aiPurpose Expose native codes capabilities and explicit adapters. */
export { createPromotionCodesService } from "./service";
export type { PromotionCodesService, PromotionCode, PromotionCodeBatch, PromotionCodeBatchReceipt } from "./contracts";
export type { PromotionCodesDependencies } from "./ports";
export type { PromotionCodesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
