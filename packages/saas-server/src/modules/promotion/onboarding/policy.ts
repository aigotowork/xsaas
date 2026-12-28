/** @aiPurpose Select independent welcome and referral enrollments from the immutable verification snapshot. */
import type { OnboardingOffer } from "./contracts";
import type { PromotionRule } from "../contracts";
import { promotionConditionsFailure } from "../claims/policy";

/** @aiPurpose Default gifts take priority over incompatible referral awards. @aiUsage Snapshot offers at first verification; use this same selector for admission and recovery. */
export function selectOnboardingOffers({ offers, registeredAt, verifiedAt, hasReferral }: {
  offers: OnboardingOffer[];
  registeredAt: number;
  verifiedAt: number;
  hasReferral: boolean;
}): SelectedOnboardingOffer[] {
  const eligible: SelectedOnboardingOffer[] = [];
  for (const offer of offers) {
    const rule = offer.terms.rules.find((candidate) => candidate.key === offer.ruleKey);
    if (!rule || verifiedAt < offer.terms.startsAt || verifiedAt >= offer.terms.endsAt) {
      continue;
    }
    // Payment product conditions are checked against the later trusted purchase, not signup.
    const conditions = rule.kind === "referral_payment" ? { ...rule.conditions, productRefs: [] } : rule.conditions;
    if (promotionConditionsFailure({ conditions, registeredAt })) {
      continue;
    }
    if (rule.kind === "onboarding" || rule.kind === "referral_registration" || rule.kind === "referral_payment") {
      eligible.push({ ...offer, rule });
    }
  }
  const onboarding = eligible.filter((offer) => offer.rule.kind === "onboarding");
  const allowsReferral = onboarding.every((offer) => offer.rule.combinesWithReferral);
  const referral = hasReferral && allowsReferral
    ? eligible.filter((offer) => offer.rule.kind !== "onboarding"
      && (onboarding.length === 0 || offer.rule.combinesWithReferral))
    : [];
  return [...onboarding, ...referral];
}

interface SelectedOnboardingOffer extends OnboardingOffer { rule: PromotionRule }
