/** @aiPurpose Pure lifecycle and concurrency decisions for campaign mutations. */
import { maximumReferralPaymentReward } from "../referral-payments/policy";
import type { CampaignKind, CampaignState, PromotionCampaign, PromotionFailure, PromotionRewardTerms, PromotionRule, PromotionSchedule } from "../contracts";

/** @aiPurpose Only a checkout has the purchase context required by generic product conditions. @aiUsage Referral payments use their dedicated payment product terms. */
export function promotionSupportsProductConditions(kind: CampaignKind): boolean {
  return kind === "checkout_discount";
}

export function campaignRewardPlans(rule: PromotionRule): Array<{ reward: PromotionRewardTerms; schedule?: PromotionSchedule }> {
  const plans: Array<{ reward: PromotionRewardTerms; schedule?: PromotionSchedule }> = [];
  if (rule.reward) {
    plans.push({ reward: rule.reward, schedule: rule.schedule });
  }
  if (rule.referralPayment) {
    plans.push({ reward: maximumReferralPaymentReward(rule.referralPayment) });
  }
  return plans;
}

export function campaignEditFailure({ campaign, expectedVersion }: {
  campaign: PromotionCampaign;
  expectedVersion: number;
}): PromotionFailure | null {
  if (campaign.state === "ended") {
    return { code: "ended" };
  }
  if (campaign.draftVersion !== expectedVersion || campaign.draftVersion >= Number.MAX_SAFE_INTEGER) {
    return { code: "revision_conflict" };
  }
  return null;
}

export function campaignStateFailure({ campaign, state }: {
  campaign: PromotionCampaign;
  state: Exclude<CampaignState, "draft">;
}): PromotionFailure | null {
  if (campaign.state === "ended" && state !== "ended") {
    return { code: "ended" };
  }
  if (campaign.activeRevision === null) {
    return { code: "not_ready" };
  }
  if (campaign.state !== state && campaign.draftVersion >= Number.MAX_SAFE_INTEGER) {
    return { code: "revision_conflict" };
  }
  return null;
}

export function campaignRuleIdentityFailure({ rules, released }: {
  rules: PromotionRule[];
  released: CampaignRuleIdentity[];
}): PromotionFailure | null {
  const identities = new Map(rules.map((rule) => [rule.key, campaignRuleIdentity(rule)]));
  for (const previous of released) {
    const next = identities.get(previous.key);
    if (next && (previous.kind !== next.kind || previous.checkInKind !== next.checkInKind
      || previous.timeZone !== next.timeZone || previous.intervalSeconds !== next.intervalSeconds)) {
      return { code: "invalid_input" };
    }
  }
  return null;
}

export function campaignRuleIdentity(rule: PromotionRule): CampaignRuleIdentity {
  return {
    key: rule.key,
    kind: rule.kind,
    checkInKind: rule.checkIn?.kind ?? null,
    timeZone: rule.checkIn?.kind === "calendar_day" ? rule.checkIn.timeZone : null,
    intervalSeconds: rule.checkIn?.kind === "rolling" ? rule.checkIn.intervalSeconds : null,
  };
}

export interface CampaignRuleIdentity {
  key: string;
  kind: CampaignKind;
  checkInKind: string | null;
  timeZone: string | null;
  intervalSeconds: number | null;
}
