import { describe, expect, it } from "vitest";
import type { CampaignTerms, PromotionCampaign, PromotionRule } from "../contracts";
import { createPromotionCampaignSchema, previewPromotionCampaignSchema, promotionCampaignTermsSchema, promotionPublishedCampaignTermsSchema, updatePromotionCampaignSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import { campaignEditFailure, campaignRewardPlans, campaignRuleIdentity, campaignRuleIdentityFailure, campaignStateFailure, promotionSupportsProductConditions } from "./policy";
import { MAX_PROMOTION_OCCURRENCES } from "../rewards/planning";

describe("campaign mutation policy", () => {
  it("requires an immutable release before any state transition", () => {
    for (const state of ["active", "paused", "ended"] as const) {
      expect(campaignStateFailure({ campaign: campaign(), state })).toEqual({ code: "not_ready" });
    }
  });

  it("allows explicit activation or pausing after publication", () => {
    for (const state of ["active", "paused", "ended"] as const) {
      expect(campaignStateFailure({ campaign: { ...campaign(), activeRevision: 1 }, state })).toBeNull();
    }
  });

  it("keeps ended terminal while allowing an idempotent end request", () => {
    const ended: PromotionCampaign = { ...campaign(), activeRevision: 1, state: "ended" };
    expect(campaignStateFailure({ campaign: ended, state: "active" })).toEqual({ code: "ended" });
    expect(campaignStateFailure({ campaign: ended, state: "paused" })).toEqual({ code: "ended" });
    expect(campaignStateFailure({ campaign: ended, state: "ended" })).toBeNull();
    expect(campaignEditFailure({ campaign: ended, expectedVersion: 1 })).toEqual({ code: "ended" });
  });

  it("rejects stale writers and exhausted versions", () => {
    expect(campaignEditFailure({ campaign: campaign(), expectedVersion: 1 })).toBeNull();
    expect(campaignEditFailure({ campaign: campaign(), expectedVersion: 2 })).toEqual({ code: "revision_conflict" });
    expect(campaignEditFailure({ campaign: { ...campaign(), draftVersion: Number.MAX_SAFE_INTEGER }, expectedVersion: Number.MAX_SAFE_INTEGER }))
      .toEqual({ code: "revision_conflict" });
  });
});

describe("stable rule identities", () => {
  it("retains check-in period identity even when a key was absent from the last release", () => {
    const original = checkInRule({ kind: "calendar_day", timeZone: "UTC" });
    const released = [campaignRuleIdentity(original)];
    expect(campaignRuleIdentityFailure({ rules: [], released })).toBeNull();
    expect(campaignRuleIdentityFailure({ rules: [checkInRule({ kind: "calendar_day", timeZone: "Asia/Shanghai" })], released }))
      .toEqual({ code: "invalid_input" });
    expect(campaignRuleIdentityFailure({ rules: [checkInRule({ kind: "rolling", intervalSeconds: 86_400 })], released }))
      .toEqual({ code: "invalid_input" });
    expect(campaignRuleIdentityFailure({ rules: [{ ...original, kind: "redeem_package", checkIn: undefined }], released }))
      .toEqual({ code: "invalid_input" });
  });

  it("rejects changing a rolling interval under the same key", () => {
    const released = [campaignRuleIdentity(checkInRule({ kind: "rolling", intervalSeconds: 86_400 }))];
    expect(campaignRuleIdentityFailure({ rules: [checkInRule({ kind: "rolling", intervalSeconds: 3600 })], released }))
      .toEqual({ code: "invalid_input" });
  });

  it("allows new reward terms under the same stable identity and explicit new rules", () => {
    const rule = checkInRule({ kind: "rolling", intervalSeconds: 86_400 });
    const released = [campaignRuleIdentity(rule)];
    expect(campaignRuleIdentityFailure({ rules: [{ ...rule, combinesWithReferral: true }], released })).toBeNull();
    expect(campaignRuleIdentityFailure({ rules: [{ ...checkInRule({ kind: "calendar_day", timeZone: "UTC" }), key: "new-key" }], released })).toBeNull();
  });
});

describe("bounded campaign terms", () => {
  it.each([
    { kind: "onboarding", productsSupported: false },
    { kind: "referral_registration", productsSupported: false },
    { kind: "referral_payment", productsSupported: false },
    { kind: "check_in", productsSupported: false },
    { kind: "redeem_package", productsSupported: false },
    { kind: "checkout_discount", productsSupported: true },
  ] as const)("$kind publishes registration windows and only supported product conditions", ({ kind, productsSupported }) => {
    const value = terms();
    const rule = value.rules[0];
    rule.kind = kind;
    rule.conditions = { ...rule.conditions, registeredAfter: 0, registeredBefore: 500 };
    if (kind === "check_in") {
      rule.checkIn = { kind: "calendar_day", timeZone: "UTC" };
    }
    if (kind === "checkout_discount") {
      rule.reward = undefined;
      rule.checkoutDiscount = { resourceOperationId: "discount", sessionGraceSeconds: 1800 };
    }
    if (kind === "referral_payment") {
      if (!rule.reward) {
        throw new Error("fixture reward missing");
      }
      rule.referralPayment = { firstPayments: 1, waitingSeconds: 0, paymentWindowSeconds: 86_400, combinesWithDiscount: false,
        productRefs: [{ id: "payment-product", revision: 1 }], reward: { kind: "fixed_package", terms: rule.reward } };
      rule.reward = undefined;
    }
    expect(promotionPublishedCampaignTermsSchema.safeParse(value).success).toBe(true);
    rule.conditions.productRefs = [{ id: "checkout-product", revision: 2 }];
    expect(promotionSupportsProductConditions(kind)).toBe(productsSupported);
    expect(promotionCampaignTermsSchema.safeParse(value).success).toBe(true);
    const published = promotionPublishedCampaignTermsSchema.safeParse(value);
    expect(published.success).toBe(productsSupported);
    if (!published.success) {
      expect(published.error.issues).toEqual(expect.arrayContaining([expect.objectContaining({ path: ["rules", 0, "conditions", "productRefs"] })]));
    }
    rule.conditions.productRefs = undefined;
    expect(promotionPublishedCampaignTermsSchema.safeParse(value).success).toBe(true);
  });

  it("accepts complete finite onboarding and independent checkout discount rules", () => {
    const value = terms();
    value.rules[0].schedule = { interval: "day", every: 1, occurrences: 7, endsAfterSeconds: 7 * 86_400 };
    expect(promotionCampaignTermsSchema.safeParse(value).success).toBe(true);
    expect(promotionCampaignTermsSchema.safeParse({ ...terms(), rules: [{ ...terms().rules[0], kind: "checkout_discount", reward: undefined,
      checkoutDiscount: { resourceOperationId: "discount", sessionGraceSeconds: 1800 } }] }).success).toBe(true);
  });

  it.each([
    { startsAt: 2000, endsAt: 2000 },
    { startsAt: 3000, endsAt: 2000 },
    { startsAt: -1 },
    { startsAt: Number.MAX_SAFE_INTEGER },
    { name: " " },
    { name: "a".repeat(201) },
    { rules: [] },
    { rules: Array.from({ length: 33 }, (_, index) => ({ ...terms().rules[0], key: String(index) })) },
    { limits: { ...terms().limits, userClaims: 0 } },
    { limits: { ...terms().limits, budgetUnits: 0.5 } },
  ])("rejects invalid time, name, rule or limit bounds (%#)", (patch) => {
    expect(promotionCampaignTermsSchema.safeParse({ ...terms(), ...patch }).success).toBe(false);
  });

  it("rejects duplicate stable keys and unknown fields rather than silently dropping them", () => {
    const value = terms();
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [value.rules[0], value.rules[0]] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, enabled: true }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], formula: "arbitrary" }] }).success).toBe(false);
  });

  it("requires rewards and rejects schedules detached from rewards or beyond the planner ceiling", () => {
    const value = terms();
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], reward: undefined }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], kind: "checkout_discount", reward: undefined, schedule: { interval: "day", every: 1, occurrences: 7 } }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], schedule: { interval: "day", every: 1, occurrences: MAX_PROMOTION_OCCURRENCES + 1 } }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], schedule: { interval: "day", every: 1, occurrences: MAX_PROMOTION_OCCURRENCES } }] }).success).toBe(true);
  });

  it("requires coherent registration windows and bounded product selectors", () => {
    const value = terms();
    const conditions = value.rules[0].conditions;
    for (const patch of [
      { registeredAfter: 3, registeredBefore: 2 },
      { productRefs: [] },
      { productRefs: Array.from({ length: 65 }, () => ({ id: "product", revision: 1 })) },
    ]) {
      expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], conditions: { ...conditions, ...patch } }] }).success).toBe(false);
    }
  });

  it("accepts real calendar zones and rolling intervals and rejects missing or unrelated check-in data", () => {
    for (const checkIn of [
      { kind: "calendar_day", timeZone: "Asia/Shanghai" },
      { kind: "rolling", intervalSeconds: 86_400 },
    ] as const) {
      expect(promotionCampaignTermsSchema.safeParse({ ...terms(), rules: [checkInRule(checkIn)] }).success).toBe(true);
    }
    for (const checkIn of [undefined, { kind: "calendar_day", timeZone: "Invalid/Zone" },
      { kind: "calendar_day", timeZone: "+08:00" }, { kind: "calendar_day", timeZone: "-05:00" },
      { kind: "rolling", intervalSeconds: 0 }]) {
      expect(promotionCampaignTermsSchema.safeParse({ ...terms(), rules: [{ ...terms().rules[0], kind: "check_in", checkIn }] }).success).toBe(false);
    }
    expect(promotionCampaignTermsSchema.safeParse({ ...terms(), rules: [{ ...terms().rules[0], checkIn: { kind: "calendar_day", timeZone: "UTC" } }] }).success).toBe(false);
  });

  it("bounds reward quantities, durations, integer budgets and fixed references", () => {
    const value = terms();
    for (const patch of [
      { quantity: 0 }, { quantity: 1_000_001 }, { quantity: 1.5 }, { delaySeconds: -1 },
      { validitySeconds: 0 }, { budgetUnits: Number.MAX_SAFE_INTEGER + 1 },
      { packageRef: { id: "a".repeat(129), revision: 1 } }, { packageRef: { id: "package", revision: 0 } },
    ]) {
      expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], reward: { ...value.rules[0].reward, ...patch } }] }).success).toBe(false);
    }
  });

  it("rejects promises with unsafe total budget, invalid delayed times or no payable occurrence", () => {
    const value = terms();
    for (const patch of [
      { reward: { ...value.rules[0].reward, budgetUnits: Number.MAX_SAFE_INTEGER }, schedule: { interval: "day", every: 1, occurrences: 2 } },
      { reward: { ...value.rules[0].reward, delaySeconds: 10 }, schedule: { interval: "day", every: 1, occurrences: 2, endsAfterSeconds: 10 } },
    ]) {
      expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...value.rules[0], ...patch }] }).success).toBe(false);
    }
    expect(promotionCampaignTermsSchema.safeParse({
      ...value, startsAt: 8_639_999_999_998_000, endsAt: 8_640_000_000_000_000,
      rules: [{ ...value.rules[0], reward: { ...value.rules[0].reward, delaySeconds: 10 } }],
    }).success).toBe(false);
  });

  it("allows an unbound checkout draft and requires its binding for publication", () => {
    const value = terms();
    const rule = { ...value.rules[0], kind: "checkout_discount", reward: undefined };
    const draftTerms = { ...value, rules: [rule] };
    expect(createPromotionCampaignSchema.safeParse({ terms: draftTerms }).success).toBe(true);
    expect(updatePromotionCampaignSchema.safeParse({ campaignId: "campaign", expectedVersion: 1, terms: draftTerms }).success).toBe(true);
    expect(previewPromotionCampaignSchema.safeParse({ terms: draftTerms }).success).toBe(true);
    expect(promotionPublishedCampaignTermsSchema.safeParse(draftTerms).success).toBe(false);
    expect(promotionPublishedCampaignTermsSchema.safeParse({ ...draftTerms, rules: [{ ...rule,
      checkoutDiscount: { resourceOperationId: "discount", sessionGraceSeconds: 1800 },
    }] }).success).toBe(true);
  });

  it("validates provided checkout bindings with bounded session grace", () => {
    const value = terms();
    const rule = { ...value.rules[0], kind: "checkout_discount", reward: undefined };
    for (const checkoutDiscount of [
      { resourceOperationId: "discount", sessionGraceSeconds: 1799 },
      { resourceOperationId: "discount", sessionGraceSeconds: 86_401 },
      { resourceOperationId: "a".repeat(256), sessionGraceSeconds: 1800 },
    ]) {
      expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, checkoutDiscount }] }).success).toBe(false);
    }
  });

  it("accepts native referral-payment terms without duplicating the top-level reward", () => {
    const value = terms();
    const referralPayment = {
      firstPayments: 3, waitingSeconds: 3600, paymentWindowSeconds: 30 * 86_400, combinesWithDiscount: false,
      productRefs: [{ id: "product", revision: 1 }],
      reward: { kind: "fixed_package", terms: value.rules[0].reward },
    };
    const rule = { ...value.rules[0], kind: "referral_payment", reward: undefined, referralPayment };
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [rule] }).success).toBe(true);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: undefined }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: { ...referralPayment, firstPayments: 101 } }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: { ...referralPayment, waitingSeconds: 366 * 86_400 + 1 } }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: { ...referralPayment, paymentWindowSeconds: undefined } }] }).success).toBe(false);
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: { ...referralPayment, paymentWindowSeconds: 366 * 86_400 + 1 } }] }).success).toBe(false);
  });

  it("validates maximum amount-ratio rewards through the native selector", () => {
    const value = terms();
    const referralPayment = {
      firstPayments: 3, waitingSeconds: 3600, paymentWindowSeconds: 30 * 86_400, combinesWithDiscount: false,
      productRefs: [{ id: "product", revision: 1 }],
      reward: { kind: "amount_ratio" as const, packageRef: { id: "credit", revision: 1 }, currency: "usd",
        quantityNumerator: 1, minorDenominator: 10, maximumQuantity: 100, budgetUnitsPerQuantity: 2 },
    };
    const rule: PromotionRule = { ...value.rules[0], kind: "referral_payment", reward: undefined, referralPayment };
    const parsed = promotionCampaignTermsSchema.safeParse({ ...value, rules: [rule] });
    expect(parsed.success).toBe(true);
    const plans = campaignRewardPlans(rule);
    expect(plans).toHaveLength(1);
    expect(plans[0].reward).toMatchObject({ quantity: 100, budgetUnits: 200, delaySeconds: 3600 });
    expect(promotionCampaignTermsSchema.safeParse({ ...value, rules: [{ ...rule, referralPayment: {
      ...referralPayment, reward: { ...referralPayment.reward, budgetUnitsPerQuantity: Number.MAX_SAFE_INTEGER },
    } }] }).success).toBe(false);
  });
});

function checkInRule(checkIn: NonNullable<PromotionRule["checkIn"]>): PromotionRule {
  return { ...terms().rules[0], kind: "check_in", checkIn };
}

function campaign(): PromotionCampaign {
  return { campaignId: "campaign", state: "draft", draft: terms(), draftVersion: 1, activeRevision: null, createdAt: 1000, updatedAt: 1000 };
}

function terms(): CampaignTerms {
  return {
    name: "Campaign",
    startsAt: 1000,
    endsAt: 2000,
    limits: { campaignClaims: 100, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
    rules: [{
      key: "welcome", kind: "onboarding", conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: { id: "welcome-package", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 },
      combinesWithReferral: false,
    }],
  };
}
