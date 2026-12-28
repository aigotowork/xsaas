/** @aiPurpose Share live personal-recipient eligibility between reward dispatch and atomic funding. */
import "server-only";
import type { BillingTarget } from "../catalog/contracts";
import type { CommerceRuntime } from "../commerce/runtime";

/** @aiPurpose Refuse a missing, unverified or suspended personal beneficiary. @aiUsage Reward dispatch pins expectedUserId; ledger funding derives the live owner of its fixed target. */
export async function isPromotionRecipientReady({ target, expectedUserId, runtime }: {
  target: BillingTarget; expectedUserId?: string; runtime: CommerceRuntime;
}): Promise<boolean> {
  const row = await runtime.repo.ledger.readPromotionRecipient({ target, expectedUserId });
  return selectPromotionRecipientFailure(row) === null;
}

/** @aiPurpose Classify a failed live eligibility read for recoverable fulfillment. @aiUsage A temporary refusal must never become a permanent ledger failure receipt. */
export function selectPromotionRecipientFailure(recipient: PromotionRecipientRow | null): "recipient_suspended" | "recipient_not_ready" | null {
  if (recipient?.ready === 1) {
    return null;
  }
  return recipient?.bannedAt !== null && recipient?.bannedAt !== undefined ? "recipient_suspended" : "recipient_not_ready";
}

interface PromotionRecipientRow {
  ready: number;
  bannedAt: number | null;
}
