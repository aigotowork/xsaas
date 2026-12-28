/** @aiPurpose Preserve UTC form precision, match validated previews and map staff resources to canonical rule identity. */
import { checkoutDiscountRevisionId } from "@xsaas/saas-server/modules/promotion/discounts/checkout/policy.ts";
import { adminPromotionTermsSchema, type AdminPromotionResourceFormInput, type AdminPromotionResourceInput } from "@xsaas/saas-server/modules/promotion/schemas/promotion-admin.ts";

/** @aiPurpose Preserve exact UTC milliseconds in normalized datetime-local text. @aiUsage Hiding sub-minute precision can leave an unseen default outside a released boundary. */
export function promotionUtcInputValue(value: unknown): string {
  if (typeof value !== "number" || !Number.isFinite(value)) {
    return "";
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) {
    return "";
  }
  return date.toISOString().slice(0, -1).replace(/\.?0+$/, "").replace(/:00$/, "");
}

/** @aiPurpose Retain a preview only for the same valid semantic terms. @aiUsage The submit resolver reorders object keys; invalid or changed drafts must hide the previous result. */
export function promotionPreviewMatchesTerms({ previewTerms, currentTerms }: { previewTerms: unknown; currentTerms: unknown }): boolean {
  const preview = adminPromotionTermsSchema.safeParse(previewTerms);
  const current = adminPromotionTermsSchema.safeParse(currentTerms);
  return preview.success && current.success && JSON.stringify(preview.data) === JSON.stringify(current.data);
}

/** @aiPurpose Derive the resource binding from real campaign identity and intended publication. @aiUsage Both Coupon and PromotionCode preparations use this mapper; never hand-format revisionId. */
export function promotionResourceCommand(input: AdminPromotionResourceFormInput): AdminPromotionResourceInput {
  const { campaignId, campaignRevision, ruleKey, ...command } = input;
  return { ...command, revisionId: checkoutDiscountRevisionId({ campaignId, revision: campaignRevision, ruleKey }) };
}
