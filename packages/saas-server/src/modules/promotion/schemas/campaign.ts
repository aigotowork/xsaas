/** @aiPurpose Validate bounded campaign drafts and staff commands against the shared terms. */
import { definitionRefSchema } from "@xsaas/saas-server/modules/billing/catalog/schemas.ts";
import type { CampaignTerms } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { PROMOTION_CURSOR_MAX_LENGTH, PROMOTION_PAGE_MAX_SIZE } from "@xsaas/saas-server/modules/promotion/queries/pagination.ts";
import { campaignRewardPlans, promotionSupportsProductConditions } from "@xsaas/saas-server/modules/promotion/campaigns/policy.ts";
import { selectCheckInPeriod } from "@xsaas/saas-server/modules/promotion/check-ins/period.ts";
import { MAX_PROMOTION_OCCURRENCES, planRewardOccurrences } from "@xsaas/saas-server/modules/promotion/rewards/planning.ts";
import { MAX_REFERRAL_PAYMENT_PRODUCTS, validateReferralPaymentRule } from "@xsaas/saas-server/modules/promotion/referral-payments/policy.ts";
import type { ReferralPaymentRule } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import { CHECKOUT_SESSION_MAX_SECONDS, CHECKOUT_SESSION_MIN_SECONDS, MAX_CHECKOUT_OPERATION_ID_LENGTH } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { trimmedString, validationKey, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";

export const PROMOTION_MAX_RULES = 32;
export const PROMOTION_MAX_PRODUCT_REFS = 64;
export const PROMOTION_CAMPAIGN_NAME_MAX_LENGTH = 200;
const MAX_TIME_ZONE_LENGTH = 100;
const MAX_QUANTITY = 1_000_000;
const MAX_SCHEDULE_EVERY = 365;
const MAX_DURATION_SECONDS = 10 * 366 * 86_400;
const MAX_TIMESTAMP = 8_640_000_000_000_000;

const nonnegativeInteger = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const positiveInteger = nonnegativeInteger.min(1);
const durationSeconds = positiveInteger.max(MAX_DURATION_SECONDS);
const invalidRule = validationKey("invalidObject");

export const promotionTimestampSchema = nonnegativeInteger.max(MAX_TIMESTAMP);
export const promotionVersionSchema = positiveInteger.max(Number.MAX_SAFE_INTEGER - 1);
const promotionCampaignStateSchema = z.enum(["active", "paused", "ended"]);
const promotionCampaignKindSchema = z.enum(["onboarding", "referral_registration", "referral_payment", "check_in", "redeem_package", "checkout_discount"]);
const promotionLimitsSchema = z.strictObject({
  campaignClaims: positiveInteger,
  userClaims: positiveInteger,
  userPeriodClaims: positiveInteger,
  budgetUnits: nonnegativeInteger,
});
const promotionRewardTermsSchema = z.strictObject({
  packageRef: definitionRefSchema,
  quantity: positiveInteger.max(MAX_QUANTITY),
  budgetUnits: nonnegativeInteger,
  delaySeconds: nonnegativeInteger.max(MAX_DURATION_SECONDS),
  validitySeconds: durationSeconds.optional(),
});
export const promotionReferralPaymentRuleSchema = z.strictObject({
  firstPayments: positiveInteger,
  waitingSeconds: nonnegativeInteger,
  paymentWindowSeconds: positiveInteger,
  combinesWithDiscount: z.boolean(),
  productRefs: z.array(definitionRefSchema).min(1).max(MAX_REFERRAL_PAYMENT_PRODUCTS),
  reward: z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("fixed_package"), terms: promotionRewardTermsSchema }),
    z.strictObject({
      kind: z.literal("amount_ratio"),
      packageRef: definitionRefSchema,
      currency: trimmedString({ min: 3, max: 3 }).regex(/^[a-z]{3}$/, validationKey("invalidString")),
      quantityNumerator: positiveInteger,
      minorDenominator: positiveInteger,
      maximumQuantity: positiveInteger.max(MAX_QUANTITY),
      budgetUnitsPerQuantity: nonnegativeInteger,
      validitySeconds: durationSeconds.optional(),
    }),
  ]),
}).refine(validateReferralPaymentRule, invalidRule) satisfies z.ZodType<ReferralPaymentRule>;
const promotionCheckoutDiscountSchema = z.strictObject({
  resourceOperationId: trimmedString({ min: 1, max: MAX_CHECKOUT_OPERATION_ID_LENGTH }),
  sessionGraceSeconds: positiveInteger.min(CHECKOUT_SESSION_MIN_SECONDS).max(CHECKOUT_SESSION_MAX_SECONDS),
});
const promotionScheduleSchema = z.strictObject({
  interval: z.enum(["day", "week", "month", "year"]),
  every: positiveInteger.max(MAX_SCHEDULE_EVERY),
  occurrences: positiveInteger.max(MAX_PROMOTION_OCCURRENCES),
  endsAfterSeconds: durationSeconds.optional(),
});
export const promotionConditionsSchema = z.strictObject({
  verifiedOnly: z.boolean(),
  personalOnly: z.boolean(),
  registeredAfter: promotionTimestampSchema.optional(),
  registeredBefore: promotionTimestampSchema.optional(),
  productRefs: z.array(definitionRefSchema).min(1).max(PROMOTION_MAX_PRODUCT_REFS).optional(),
}).refine((value) => value.registeredAfter === undefined || value.registeredBefore === undefined
  || value.registeredAfter < value.registeredBefore, validationKey("invalidDate"));

const checkInSchema = z.discriminatedUnion("kind", [
  z.strictObject({
    kind: z.literal("calendar_day"),
    timeZone: trimmedString({ min: 1, max: MAX_TIME_ZONE_LENGTH }).refine(isTimeZone, validationKey("invalidString")),
  }),
  z.strictObject({ kind: z.literal("rolling"), intervalSeconds: durationSeconds }),
]);

export const promotionRuleSchema = z.strictObject({
  key: idField(),
  kind: promotionCampaignKindSchema,
  conditions: promotionConditionsSchema,
  reward: promotionRewardTermsSchema.optional(),
  schedule: promotionScheduleSchema.optional(),
  checkIn: checkInSchema.optional(),
  combinesWithReferral: z.boolean(),
  referralPayment: promotionReferralPaymentRuleSchema.optional(),
  checkoutDiscount: promotionCheckoutDiscountSchema.optional(),
}).superRefine((rule, context) => {
  if ((rule.kind === "check_in") !== (rule.checkIn !== undefined)) {
    context.addIssue({ code: "custom", path: ["checkIn"], message: invalidRule });
  }
  if (rule.kind !== "checkout_discount" && rule.kind !== "referral_payment" && rule.reward === undefined) {
    context.addIssue({ code: "custom", path: ["reward"], message: invalidRule });
  }
  if (rule.schedule && !rule.reward) {
    context.addIssue({ code: "custom", path: ["schedule"], message: invalidRule });
  }
  if ((rule.kind === "referral_payment") !== (rule.referralPayment !== undefined)) {
    context.addIssue({ code: "custom", path: ["referralPayment"], message: invalidRule });
  }
  if (rule.kind !== "checkout_discount" && rule.checkoutDiscount !== undefined) {
    context.addIssue({ code: "custom", path: ["checkoutDiscount"], message: invalidRule });
  }
});

export const promotionCampaignTermsSchema = z.strictObject({
  name: trimmedString({ min: 1, max: PROMOTION_CAMPAIGN_NAME_MAX_LENGTH }),
  startsAt: promotionTimestampSchema,
  endsAt: promotionTimestampSchema,
  limits: promotionLimitsSchema,
  rules: z.array(promotionRuleSchema).min(1).max(PROMOTION_MAX_RULES),
}).superRefine((terms, context) => {
  if (terms.startsAt >= terms.endsAt) {
    context.addIssue({ code: "custom", path: ["endsAt"], message: validationKey("invalidDate") });
  }
  if (new Set(terms.rules.map((rule) => rule.key)).size !== terms.rules.length) {
    context.addIssue({ code: "custom", path: ["rules"], message: invalidRule });
  }
  for (const [index, rule] of terms.rules.entries()) {
    try {
      for (const { reward, schedule } of campaignRewardPlans(rule)) {
        for (const anchor of [terms.startsAt, terms.endsAt - 1]) {
          const occurrences = planRewardOccurrences({ claimId: rule.key, reward, schedule, anchor });
          if (occurrences.length === 0) {
            context.addIssue({ code: "custom", path: ["rules", index, "schedule"], message: invalidRule });
          }
        }
      }
    } catch {
      context.addIssue({ code: "custom", path: ["rules", index, "reward"], message: invalidRule });
    }
  }
}) satisfies z.ZodType<CampaignTerms>;

export const promotionPublishedCampaignTermsSchema = promotionCampaignTermsSchema.superRefine((terms, context) => {
  for (const [index, rule] of terms.rules.entries()) {
    if (rule.conditions.productRefs?.length && !promotionSupportsProductConditions(rule.kind)) {
      context.addIssue({ code: "custom", path: ["rules", index, "conditions", "productRefs"], message: invalidRule });
    }
    if (rule.kind === "checkout_discount" && rule.checkoutDiscount === undefined) {
      context.addIssue({ code: "custom", path: ["rules", index, "checkoutDiscount"], message: invalidRule });
    }
  }
});

export const previewPromotionCampaignSchema = z.strictObject({
  terms: promotionCampaignTermsSchema,
});
export const createPromotionCampaignSchema = previewPromotionCampaignSchema.extend({
  now: promotionTimestampSchema.optional(),
});
export const updatePromotionCampaignSchema = createPromotionCampaignSchema.extend({
  campaignId: idField(),
  expectedVersion: promotionVersionSchema,
});
export const publishPromotionCampaignSchema = z.strictObject({
  campaignId: idField(),
  expectedVersion: promotionVersionSchema,
  now: promotionTimestampSchema.optional(),
});
export const setPromotionCampaignStateSchema = z.strictObject({
  campaignId: idField(),
  state: promotionCampaignStateSchema,
  now: promotionTimestampSchema.optional(),
});
export const getPromotionCampaignSchema = z.strictObject({ campaignId: idField() });
export const getPromotionCampaignRevisionSchema = getPromotionCampaignSchema.extend({ revision: promotionVersionSchema.optional() });
export const promotionCampaignPageSchema = z.strictObject({
  limit: positiveInteger.max(PROMOTION_PAGE_MAX_SIZE).optional(),
  cursor: trimmedString({ min: 1, max: PROMOTION_CURSOR_MAX_LENGTH }).optional(),
});
export const promotionCampaignCursorSchema = z.strictObject({
  createdAt: promotionTimestampSchema,
  campaignId: idField(),
});
export const listPublishedPromotionCampaignsSchema = z.strictObject({
  kind: promotionCampaignKindSchema.optional(),
  page: promotionCampaignPageSchema.optional(),
  now: promotionTimestampSchema.optional(),
});

export type PromotionCampaignTermsInput = z.output<typeof promotionCampaignTermsSchema>;

function isTimeZone(timeZone: string): boolean {
  return selectCheckInPeriod({ checkIn: { kind: "calendar_day", timeZone }, now: 0, latestClaim: null }).ok;
}
