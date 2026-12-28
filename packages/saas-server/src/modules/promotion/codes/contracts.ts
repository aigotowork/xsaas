/** @aiPurpose Native redemption code management and trusted customer admission boundary. */
import type { PromotionActor, PromotionClaimReceipt, PromotionDecision, PromotionPage, PromotionPageInput, PromotionResult } from "../contracts";

/** @aiPurpose One bounded generation operation and aggregate claim allowance. @aiUsage count is issued codes; maximumClaims caps all claims across those codes. */
export interface PromotionCodeBatch {
  batchId: string;
  campaignId: string;
  ruleKey: string;
  label: string;
  count: number;
  maximumClaims: number;
  disabledAt: number | null;
  createdAt: number;
}

/** @aiPurpose Persistent code terms independent of campaign revision. @aiUsage Window uses UTC milliseconds and exclusive endsAt; disabledAt never deletes claims. */
export interface PromotionCode {
  codeId: string;
  batchId: string;
  campaignId: string;
  ruleKey: string;
  code: string;
  maximumClaims: number;
  maximumUserClaims: number;
  startsAt: number;
  endsAt: number;
  disabledAt: number | null;
  createdAt: number;
}

/** @aiPurpose Bounded batch command for a released redeem_package rule. @aiUsage 1–100 codes; requestKey identifies one original issuance for the trusted staff actor; only trusted adapters may supply now. */
export interface CreatePromotionCodeBatchInput {
  requestKey: string;
  campaignId: string;
  ruleKey: string;
  label: string;
  count: number;
  batchMaximumClaims: number;
  maximumClaims: number;
  maximumUserClaims: number;
  startsAt: number;
  endsAt: number;
  now?: number;
}

/** @aiPurpose Original generation receipt with all generated plaintext codes. @aiUsage Same actor/key and terms return original identities with current disable markers; codes are ordered by descending codeId. */
export interface PromotionCodeBatchReceipt { batch: PromotionCodeBatch; codes: PromotionCode[] }

/** @aiPurpose Customer input plus server-resolved identity. @aiUsage Actor facts and now must never come from browser input; code matching is case sensitive after trimming. */
export interface PreviewPromotionCodeInput { actor: PromotionActor; code: string; now?: number }

/** @aiPurpose Idempotent redemption request. @aiUsage requestKey is 1–128 characters; reuse it after an unknown response; a new key is a new attempt subject to all caps. */
interface RedeemPromotionCodeInput extends PreviewPromotionCodeInput { requestKey: string }

/** @aiPurpose Redemption operations shared by staff, customer and machine adapters. @aiUsage Admin methods require prior staff authorization; claims core owns all code/batch admission guards and reward writes. */
export interface PromotionCodesService {
  createBatch(input: { actorUserId: string; command: CreatePromotionCodeBatchInput }): Promise<PromotionResult<PromotionCodeBatchReceipt>>;
  getBatch(input: { batchId: string }): Promise<PromotionCodeBatch | null>;
  getCode(input: { codeId: string }): Promise<PromotionCode | null>;
  listBatches(input: { campaignId?: string; page?: PromotionPageInput; issuance?: { actorUserId: string; requestKey: string } }): Promise<PromotionPage<PromotionCodeBatch>>;
  listCodes(input: { batchId?: string; campaignId?: string; page?: PromotionPageInput }): Promise<PromotionPage<PromotionCode>>;
  disableBatch(input: { batchId: string; now?: number }): Promise<PromotionResult<PromotionCodeBatch>>;
  disableCode(input: { codeId: string; now?: number }): Promise<PromotionResult<PromotionCode>>;
  preview(input: PreviewPromotionCodeInput): Promise<PromotionResult<PromotionDecision>>;
  redeem(input: RedeemPromotionCodeInput): Promise<PromotionResult<PromotionClaimReceipt>>;
}
