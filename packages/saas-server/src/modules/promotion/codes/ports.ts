/** @aiPurpose Isolate issuance persistence without splitting its batch or replay identity. */
import type { PromotionCodesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
import type { PromotionClaimsService } from "../contracts";
export interface PromotionCodesDependencies {
  repo: PromotionCodesRepo; claims: Pick<PromotionClaimsService, "preview" | "claim">; now: () => number; newId: () => string;
}
