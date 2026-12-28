/** @aiPurpose Encode immutable admission identity for replay and atomic storage. */
import { promotionClaimParameters } from "./policy";
import type { AdmissionInput } from "./ports";

export function commandParameters(input: AdmissionInput): string {
  return "reward" in input ? JSON.stringify([promotionClaimParameters(input), input.sourceOccurredAt,
    input.reward.packageRef.id, input.reward.packageRef.revision, input.reward.quantity, input.reward.budgetUnits,
    input.reward.delaySeconds, input.reward.validitySeconds ?? null]) : promotionClaimParameters(input);
}

