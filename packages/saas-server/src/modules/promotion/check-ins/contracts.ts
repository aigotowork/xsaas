/** @aiPurpose Explicit calendar and rolling check-in status and claims. */
import type { PromotionActor, PromotionClaimReceipt, PromotionFailure, PromotionResult } from "../contracts";

/** @aiPurpose Trusted check-in command. @aiUsage Resolve actor on the server; now is UTC milliseconds for trusted clock adapters only. */
export interface CheckInInput { actor: PromotionActor; campaignId: string; ruleKey: string; now?: number }
/** @aiPurpose Advisory eligibility with an existing receipt when this period was accepted. @aiUsage nextEligibleAt is null when no temporal wait is known; failure also carries core admission refusals. */
export interface CheckInStatus {
  campaignId: string;
  ruleKey: string;
  periodKey: string;
  eligible: boolean;
  nextEligibleAt: number | null;
  lastClaimAt: number | null;
  currentClaim: PromotionClaimReceipt | null;
  failure?: PromotionFailure;
}

/** @aiPurpose Revision-independent check-in identity. @aiUsage period/request/source keys are derived on the server; claim admission delegates to core. */
export interface PromotionCheckInsService {
  getStatus(input: CheckInInput): Promise<PromotionResult<CheckInStatus>>;
  claim(input: CheckInInput): Promise<PromotionResult<PromotionClaimReceipt>>;
}
