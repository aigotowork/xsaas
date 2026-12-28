import type { CampaignRevision } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { CreatePromotionCodeBatchInput, PromotionCode, PromotionCodeBatch, PromotionCodeBatchReceipt, PromotionCodesService } from "@xsaas/saas-server/modules/promotion/codes/contracts.ts";

export interface PromotionCodesRepo {
  findIssuance(input: { actorUserId: string; command: CreatePromotionCodeBatchInput }): Promise<PromotionCodeBatchReceipt | null>;
  getReleased(input: { campaignId: string }): Promise<CampaignRevision | null>;
  issueAtomically(input: { actorUserId: string; requestKey: string; batch: PromotionCodeBatch; codes: PromotionCode[] }): Promise<void>;
  getBatch: PromotionCodesService["getBatch"];
  getCode: PromotionCodesService["getCode"];
  listBatches: PromotionCodesService["listBatches"];
  listCodes: PromotionCodesService["listCodes"];
  disableBatch: PromotionCodesService["disableBatch"];
  disableCode: PromotionCodesService["disableCode"];
  findCode(input: { code: string }): Promise<PromotionCode | null>;
}
