/** @aiPurpose Expand a finite promotion promise without drifting its original verification anchor. */
import { anchoredBoundary } from "@xsaas/saas-server/modules/billing/fulfillment/calendar.ts";
import type { DefinitionRef } from "@xsaas/saas-server/modules/billing/catalog/contracts.ts";
import type { PromotionRewardTerms, PromotionSchedule } from "../contracts";

const DAY_MS = 86_400_000;
/** @aiPurpose Bound the durable promise and catch-up work. @aiUsage Campaign publication and reward planning share this ceiling. */
export const MAX_PROMOTION_OCCURRENCES = 120;

/** @aiPurpose Fixed one-time grant terms for one occurrence. @aiUsage Persist occurrence identity and all terms together with admission. */
export interface RewardOccurrence {
  occurrence: number;
  occurrenceKey: string;
  packageRef: DefinitionRef;
  quantity: number;
  budgetUnits: number;
  startsAt: number;
  expiresAt: number | null;
}

/** @aiPurpose Plan the entire bounded promise before budget admission. @aiUsage anchor and optional exclusive eligibilityEndsAt come from frozen enrollment; never pass recovery time as anchor. */
export function planRewardOccurrences({ claimId, reward, schedule, anchor, eligibilityEndsAt }: {
  claimId: string;
  reward: PromotionRewardTerms;
  schedule?: PromotionSchedule;
  anchor: number;
  eligibilityEndsAt?: number;
}): RewardOccurrence[] {
  validatePlan({ claimId, reward, schedule, anchor, eligibilityEndsAt });
  const cutoff = Math.min(eligibilityEndsAt ?? Infinity,
    schedule?.endsAfterSeconds === undefined ? Infinity : checkedTime(anchor + schedule.endsAfterSeconds * 1000));
  const result: RewardOccurrence[] = [];
  for (let occurrence = 0; occurrence < (schedule?.occurrences ?? 1); occurrence++) {
    const boundary = occurrenceBoundary({ anchor, occurrence, schedule });
    const startsAt = checkedTime(boundary + reward.delaySeconds * 1000);
    if (startsAt >= cutoff) {
      break;
    }
    const expiresAt = reward.validitySeconds === undefined ? null : checkedTime(startsAt + reward.validitySeconds * 1000);
    result.push({ occurrence, occurrenceKey: JSON.stringify([claimId, occurrence]), packageRef: reward.packageRef,
      quantity: reward.quantity, budgetUnits: reward.budgetUnits, startsAt, expiresAt });
  }
  if (!Number.isSafeInteger(result.length * reward.budgetUnits)) {
    throw new Error("promotion_budget_overflow");
  }
  return result;
}

function occurrenceBoundary({ anchor, occurrence, schedule }: { anchor: number; occurrence: number; schedule?: PromotionSchedule }): number {
  if (!schedule) {
    return anchor;
  }
  const offset = occurrence * schedule.every;
  if (!Number.isSafeInteger(offset)) {
    throw new Error("promotion_invalid_schedule");
  }
  if (schedule.interval === "day" || schedule.interval === "week") {
    return checkedTime(anchor + offset * DAY_MS * (schedule.interval === "week" ? 7 : 1));
  }
  return checkedTime(anchoredBoundary({ anchor, offset, interval: schedule.interval }));
}

function validatePlan({ claimId, reward, schedule, anchor, eligibilityEndsAt }: {
  claimId: string; reward: PromotionRewardTerms; schedule?: PromotionSchedule; anchor: number; eligibilityEndsAt?: number;
}): void {
  checkedTime(anchor);
  if (eligibilityEndsAt !== undefined) {
    checkedTime(eligibilityEndsAt);
  }
  if (!claimId || !reward.packageRef.id || !positiveInteger(reward.packageRef.revision)
    || !positiveInteger(reward.quantity) || !Number.isSafeInteger(reward.budgetUnits) || reward.budgetUnits < 0
    || !Number.isSafeInteger(reward.delaySeconds) || reward.delaySeconds < 0
    || (reward.validitySeconds !== undefined && !positiveInteger(reward.validitySeconds))) {
    throw new Error("promotion_invalid_reward_terms");
  }
  if (schedule && (!["day", "week", "month", "year"].includes(schedule.interval)
    || !positiveInteger(schedule.every) || !positiveInteger(schedule.occurrences) || schedule.occurrences > MAX_PROMOTION_OCCURRENCES
    || (schedule.endsAfterSeconds !== undefined && !positiveInteger(schedule.endsAfterSeconds)))) {
    throw new Error("promotion_invalid_schedule");
  }
}

function checkedTime(value: number): number {
  if (!Number.isSafeInteger(value) || value < 0 || !Number.isFinite(new Date(value).getTime())) {
    throw new Error("promotion_invalid_time");
  }
  return value;
}

function positiveInteger(value: number): boolean {
  return Number.isSafeInteger(value) && value > 0;
}
