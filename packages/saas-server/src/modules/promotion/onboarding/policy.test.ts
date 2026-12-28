/** @aiPurpose Prove independent welcome admission, explicit referral composition and immutable snapshot eligibility. */
import { describe, expect, test } from "vitest";
import type { CampaignTerms, PromotionRule } from "../contracts";
import type { OnboardingOffer } from "./contracts";
import { selectOnboardingOffers } from "./policy";

const verifiedAt = Date.UTC(2026, 10, 1, 12);
const registeredAt = verifiedAt - 3_600_000;

describe("first-verification offer selection", () => {
  test("a new user without any invitation receives all configured default gifts", () => {
    const selected = select({ offers: [offer({ kind: "onboarding" }), offer({ kind: "referral_registration" })], hasReferral: false });
    expect(selected.map((item) => item.rule.kind)).toEqual(["onboarding"]);
  });

  test("explicitly compatible default, invitation and payment terms are independent enrollments", () => {
    const selected = select({ offers: [offer({ kind: "onboarding" }), offer({ kind: "referral_registration" }), offer({ kind: "referral_payment" })] });
    expect(selected.map((item) => item.rule.kind)).toEqual(["onboarding", "referral_registration", "referral_payment"]);
  });

  test.each(["onboarding", "referral_registration"] as const)("incompatible %s keeps the unconditional default gift", (kind) => {
    const offers = [offer({ kind: "onboarding", combines: kind !== "onboarding" }),
      offer({ kind: "referral_registration", combines: kind !== "referral_registration" })];
    expect(select({ offers }).map((item) => item.rule.kind)).toEqual(["onboarding"]);
  });

  test("referral-only campaigns are supported without requiring a default campaign", () => {
    expect(select({ offers: [offer({ kind: "referral_registration", combines: false })] })).toHaveLength(1);
  });

  test("uses the original verification time and preserves the package, schedule and revision", () => {
    const original = offer({ kind: "onboarding" });
    const [selected] = select({ offers: [original] });
    expect(selected).toMatchObject({ campaignRevision: original.campaignRevision, terms: original.terms });
    expect(selected.rule).toBe(original.terms.rules[0]);
  });

  test("registration bounds are inclusive at start and exclusive at end", () => {
    const current = offer({ kind: "onboarding" });
    current.terms.rules[0].conditions.registeredAfter = registeredAt;
    expect(select({ offers: [current] })).toHaveLength(1);
    current.terms.rules[0].conditions.registeredBefore = registeredAt;
    expect(select({ offers: [current] })).toHaveLength(0);
  });

  test("campaign windows are exclusive at end and product-dependent gifts cannot qualify at verification", () => {
    const ended = offer({ kind: "onboarding" });
    ended.terms.endsAt = verifiedAt;
    const product = offer({ kind: "onboarding" });
    product.terms.rules[0].conditions.productRefs = [{ id: "required-product", revision: 1 }];
    expect(select({ offers: [ended, product] })).toEqual([]);
  });

  test("payment product conditions wait for a real purchase while registration bounds still apply", () => {
    const payment = offer({ kind: "referral_payment" });
    payment.terms.rules[0].conditions.productRefs = [{ id: "qualifying-product", revision: 1 }];
    expect(select({ offers: [payment] })).toHaveLength(1);
    payment.terms.rules[0].conditions.registeredBefore = registeredAt;
    expect(select({ offers: [payment] })).toEqual([]);
  });
});

function select({ offers, hasReferral = true }: { offers: OnboardingOffer[]; hasReferral?: boolean }) {
  return selectOnboardingOffers({ offers, hasReferral, registeredAt, verifiedAt });
}

function offer({ kind, combines = true }: { kind: PromotionRule["kind"]; combines?: boolean }): OnboardingOffer {
  const terms: CampaignTerms = {
    name: `Configured ${kind}`, startsAt: verifiedAt - 1, endsAt: verifiedAt + 86_400_000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 1_000 },
    rules: [{ key: kind, kind, combinesWithReferral: combines, conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: { id: "configured-welcome-package", revision: 3 }, quantity: 1, budgetUnits: 10, delaySeconds: 0, validitySeconds: 604_800 },
      schedule: { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 604_800 } }],
  };
  return { campaignId: `campaign-${kind}`, campaignRevision: 2, ruleKey: kind, terms };
}
