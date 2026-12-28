/** @aiPurpose Pin shared native validation and prevent trusted clock input through staff surfaces. */
import { expect, test } from "vitest";
import { adminPromotionCreateSchema, adminPromotionCodeBatchCreateSchema, adminPromotionCodeBatchTermsSchema, adminPromotionCodeBatchListSchema, adminPromotionCodeListSchema, adminPromotionResourcePrepareSchema, adminPromotionResourceImportSchema, adminPromotionRewardsListSchema, adminPromotionResourceFormSchema, adminPromotionTermsSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";
import { promotionPreviewMatchesTerms, promotionResourceCommand, promotionUtcInputValue } from "./forms";
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { promotionCodeBatchFailure } from "@xsaas/saas-server/modules/promotion/codes/policy.ts";
import { promotionPublishedCampaignTermsSchema } from "@xsaas/saas-server/modules/promotion/schemas/campaign.ts";
import { adminPromotionCodeBatchQuerySchema, adminPromotionCodeQuerySchema } from "@xsaas/saas-server/modules/api/schemas/promotion-admin.schema.ts";

const terms = {
  name: "Campaign", startsAt: 1000, endsAt: 100000,
  limits: { campaignClaims: 10, userClaims: 1, userPeriodClaims: 1, budgetUnits: 100 },
  rules: [{ key: "welcome", kind: "onboarding", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false,
    reward: { packageRef: { id: "sample-package", revision: 1 }, quantity: 1, budgetUnits: 1, delaySeconds: 0 } }],
};
const batch = { requestKey: "original-command", campaignId: "campaign", ruleKey: "redeem", label: "Batch", count: 2, batchMaximumClaims: 2,
  maximumClaims: 1, maximumUserClaims: 1, startsAt: 1000, endsAt: 100000 };
const resource = { scope: { provider: "stripe", accountId: "acct_test", mode: "test" }, revisionId: "campaign:1:rule", requestKey: "fixed-operation",
  terms: { kind: "coupon", discount: { kind: "percent", basisPoints: 1000 }, duration: { kind: "once" }, productIds: [], maxRedemptions: null, redeemBy: null } };

test.each([
  ["2026-11-01T03:26:00.000Z", "2026-11-01T03:26"],
  ["2026-11-01T03:26:14.000Z", "2026-11-01T03:26:14"],
  ["2026-11-01T03:26:14.001Z", "2026-11-01T03:26:14.001"],
  ["2026-11-01T03:26:14.010Z", "2026-11-01T03:26:14.01"],
  ["2026-11-01T03:26:14.100Z", "2026-11-01T03:26:14.1"],
  ["2026-11-01T03:26:14.450Z", "2026-11-01T03:26:14.45"],
  ["2026-11-01T03:26:59.999Z", "2026-11-01T03:26:59.999"],
])("UTC form text preserves the exact native timestamp %s", (iso, expected) => {
  const timestamp = Date.parse(iso);
  const value = promotionUtcInputValue(timestamp);
  expect(value).toBe(expected);
  expect(Date.parse(`${value}Z`)).toBe(timestamp);
});

test.each([undefined, null, "", Number.NaN, Number.POSITIVE_INFINITY])("absent or non-finite UTC form values stay empty (%#)", (value) => {
  expect(promotionUtcInputValue(value)).toBe("");
});

test("UTC formatting distinguishes the maximum JS Date from a finite value outside its range", () => {
  const maximumTimestamp = 8_640_000_000_000_000;
  expect(promotionUtcInputValue(maximumTimestamp)).toBe("+275760-09-13T00:00");
  expect(promotionUtcInputValue(maximumTimestamp + 1)).toBe("");
});

test("a later code default in the same minute stays distinguishable from the released end", () => {
  const startsAt = Date.parse("2026-11-01T03:21:00.000Z");
  const endsAt = Date.parse("2026-11-02T03:26:14.450Z");
  const later = endsAt + 2000;
  expect(new Date(later).toISOString().slice(0, 16)).toBe(new Date(endsAt).toISOString().slice(0, 16));
  expect(promotionUtcInputValue(later)).not.toBe(promotionUtcInputValue(endsAt));
  const revision = { ...adminPromotionTermsSchema.parse({ ...terms, startsAt, endsAt,
    rules: terms.rules.map((rule) => ({ ...rule, key: batch.ruleKey, kind: "redeem_package" })) }),
    campaignId: batch.campaignId, revision: 1, publishedAt: startsAt };
  const input = adminPromotionCodeBatchCreateSchema.parse({ ...batch, startsAt, endsAt: later });
  expect(promotionCodeBatchFailure({ input, revision })).toEqual({ code: "invalid_input" });
  const selectedEnd = Date.parse(`${promotionUtcInputValue(endsAt)}Z`);
  expect(selectedEnd).toBe(endsAt);
  expect(promotionCodeBatchFailure({ input: { ...input, endsAt: selectedEnd }, revision })).toBeUndefined();
});

test("campaign commands reuse canonical terms and reject a browser clock", () => {
  expect(adminPromotionCreateSchema.safeParse({ terms }).success).toBe(true);
  expect(adminPromotionCreateSchema.safeParse({ terms, now: 123 }).success).toBe(false);
  expect(adminPromotionCreateSchema.safeParse({ terms: { ...terms, endsAt: terms.startsAt } }).success).toBe(false);
  const checkout = { key: "checkout", kind: "checkout_discount", conditions: { verifiedOnly: true, personalOnly: true }, combinesWithReferral: false };
  expect(adminPromotionCreateSchema.safeParse({ terms: { ...terms, rules: [checkout] } }).success).toBe(true);
  expect(promotionPublishedCampaignTermsSchema.safeParse({ ...terms, rules: [checkout] }).success).toBe(false);
  expect(adminPromotionCreateSchema.safeParse({ terms: { ...terms, rules: [{ ...checkout, checkoutDiscount: { resourceOperationId: "operation", sessionGraceSeconds: 1800 } }] } }).success).toBe(true);
});

test.each(["onboarding", "redeem_package", "check_in"])("preview survives resolver key reordering for %s terms", (kind) => {
  const currentTerms = { ...terms, rules: terms.rules.map((rule) => ({ ...rule, kind,
    ...(kind === "check_in" ? { checkIn: { kind: "calendar_day", timeZone: "UTC" } } : {}),
    ...(kind === "onboarding" ? { schedule: { interval: "day", every: 1, occurrences: 7 } } : {}),
  })) };
  const previewTerms = adminPromotionTermsSchema.parse(currentTerms);
  expect(JSON.stringify(previewTerms)).not.toBe(JSON.stringify(currentTerms));
  expect(promotionPreviewMatchesTerms({ previewTerms, currentTerms })).toBe(true);
});

test("preview uses the same string normalization as submitted terms", () => {
  expect(promotionPreviewMatchesTerms({ previewTerms: terms, currentTerms: { ...terms, name: " Campaign " } })).toBe(true);
});

test.each([
  { ...terms, name: "Changed campaign" },
  { ...terms, endsAt: terms.endsAt + 1 },
  { ...terms, limits: { ...terms.limits, budgetUnits: 101 } },
  { ...terms, rules: terms.rules.map((rule) => ({ ...rule, reward: { ...rule.reward, quantity: 2 } })) },
  { ...terms, rules: terms.rules.map((rule) => ({ ...rule, reward: { ...rule.reward, packageRef: { id: "other-package", revision: 1 } } })) },
  { ...terms, rules: terms.rules.map((rule) => ({ ...rule, schedule: { interval: "day", every: 1, occurrences: 7 } })) },
])("preview is hidden after a valid draft changes (%#)", (currentTerms) => {
  expect(adminPromotionTermsSchema.safeParse(currentTerms).success).toBe(true);
  expect(promotionPreviewMatchesTerms({ previewTerms: terms, currentTerms })).toBe(false);
});

test.each([
  undefined,
  {},
  { ...terms, name: "" },
  { ...terms, endsAt: terms.startsAt },
  { ...terms, rules: terms.rules.map((rule) => ({ ...rule, reward: { ...rule.reward, quantity: 0 } })) },
])("preview never matches an invalid or missing draft (%#)", (invalidTerms) => {
  expect(promotionPreviewMatchesTerms({ previewTerms: terms, currentTerms: invalidTerms })).toBe(false);
  expect(promotionPreviewMatchesTerms({ previewTerms: invalidTerms, currentTerms: terms })).toBe(false);
  expect(promotionPreviewMatchesTerms({ previewTerms: invalidTerms, currentTerms: invalidTerms })).toBe(false);
});

test("batch schema retains native refinements after refusing clock input", () => {
  expect(adminPromotionCodeBatchCreateSchema.safeParse(batch).success).toBe(true);
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, now: 123 }).success).toBe(false);
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, maximumUserClaims: 2 }).success).toBe(false);
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, startsAt: batch.endsAt }).success).toBe(false);
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, count: 101 }).success).toBe(false);
});

test("issuance keys are required, bounded, case-sensitive and never trimmed", () => {
  const { requestKey: __key, ...termsOnly } = batch;
  expect(adminPromotionCodeBatchCreateSchema.safeParse(termsOnly).success).toBe(false);
  for (const requestKey of ["", "x".repeat(129)]) {
    expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, requestKey }).success).toBe(false);
  }
  for (const requestKey of ["CaseSensitive ", "casesensitive ", "x".repeat(128)]) {
    expect(adminPromotionCodeBatchCreateSchema.parse({ ...batch, requestKey }).requestKey).toBe(requestKey);
  }
  expect(adminPromotionCodeBatchTermsSchema.parse(termsOnly)).toEqual(termsOnly);
  expect(adminPromotionCodeBatchTermsSchema.safeParse({ ...termsOnly, maximumUserClaims: 2 }).success).toBe(false);
  expect(adminPromotionCodeBatchTermsSchema.safeParse({ ...termsOnly, endsAt: termsOnly.startsAt }).success).toBe(false);
});

test("exact issuance lookup accepts only the caller key and never an actor, issuance envelope, clock or cursor", () => {
  expect(adminPromotionCodeBatchListSchema.safeParse({}).success).toBe(true);
  expect(adminPromotionCodeBatchListSchema.parse({ requestKey: "Original " }).requestKey).toBe("Original ");
  expect(adminPromotionCodeBatchQuerySchema.safeParse({ requestKey: "Original ", limit: 100 }).success).toBe(true);
  for (const input of [{ requestKey: "key", page: { cursor: "cursor" } }, { actorUserId: "foreign" }, { issuance: { actorUserId: "foreign", requestKey: "key" } }, { now: 123 }]) {
    expect(adminPromotionCodeBatchListSchema.safeParse(input).success).toBe(false);
  }
  for (const input of [{ requestKey: "key", cursor: "cursor" }, { actorUserId: "foreign" }, { issuance: "foreign" }, { now: 123 }]) {
    expect(adminPromotionCodeBatchQuerySchema.safeParse(input).success).toBe(false);
  }
  expect(adminPromotionCodeListSchema.safeParse({ requestKey: "key" }).success).toBe(false);
  expect(adminPromotionCodeQuerySchema.safeParse({ requestKey: "key" }).success).toBe(false);
  expect(adminPromotionCodeBatchCreateSchema.safeParse({ ...batch, actorUserId: "foreign" }).success).toBe(false);
});

test("resource terms delegate cross-field currency and timestamp rules to native policy", () => {
  expect(adminPromotionResourcePrepareSchema.safeParse(resource).success).toBe(true);
  expect(adminPromotionResourceImportSchema.safeParse({ ...resource, providerObjectId: "coupon_existing" }).success).toBe(true);
  expect(adminPromotionResourceImportSchema.safeParse(resource).success).toBe(false);
  expect(adminPromotionResourcePrepareSchema.safeParse({ ...resource, terms: { ...resource.terms, redeemBy: 1001 } }).success).toBe(false);
  const code = { kind: "promotion_code", couponResourceId: "original-coupon", code: "SAVE", customerId: null, expiresAt: null,
    maxRedemptions: null, firstTimeTransaction: true, minimumAmountMinor: 100, minimumAmountCurrency: null };
  expect(adminPromotionResourcePrepareSchema.safeParse({ ...resource, terms: code }).success).toBe(false);
  expect(adminPromotionResourcePrepareSchema.safeParse({ ...resource, terms: { ...code, minimumAmountCurrency: "usd" } }).success).toBe(true);
});

test("staff reward queries are bounded and never accept arbitrary grant commands", () => {
  expect(adminPromotionRewardsListSchema.safeParse({ page: { limit: 100 } }).success).toBe(true);
  expect(adminPromotionRewardsListSchema.safeParse({ page: { limit: 101 } }).success).toBe(false);
  expect(adminPromotionRewardsListSchema.safeParse({ quantity: 100, packageId: "arbitrary" }).success).toBe(false);
});

test("resource forms bind the exact immutable checkout campaign identity", () => {
  const input = adminPromotionResourceFormSchema.parse({ scope: resource.scope, requestKey: resource.requestKey, terms: resource.terms,
    campaignId: "campaign", campaignRevision: 3, ruleKey: "discount" });
  const command = promotionResourceCommand(input);
  expect(command.revisionId).toBe(checkoutDiscountRevisionId({ campaignId: "campaign", revision: 3, ruleKey: "discount" }));
  expect(adminPromotionResourcePrepareSchema.safeParse(command).success).toBe(true);
  expect(command.requestKey).toBe(input.requestKey);
});
