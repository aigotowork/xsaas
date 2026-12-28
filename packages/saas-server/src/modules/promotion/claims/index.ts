/** @aiPurpose Expose native claims capabilities and explicit adapters. */
export { createPromotionClaimsService } from "./service";
export type { PromotionClaimsService } from "../contracts";
export type { PromotionClaimsDependencies } from "./ports";
export type { PromotionClaimsRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
