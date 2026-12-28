/** @aiPurpose Read local discount readiness for publication without constructing a Stripe provider. */
import "server-only";
import type { PromotionRule } from "../contracts";
import type { DiscountResource } from "../discounts/resources/contracts";
import { validateCheckoutDiscountPublication } from "../discounts/checkout/offers";

export async function validateCampaignCheckout({ campaignId, revision, rule, now, readResource }: CampaignCheckoutValidationInput & {
  readResource: (input: { operationId: string }) => Promise<DiscountResource | null>;
}): Promise<boolean> {
  return validateCheckoutDiscountPublication({ campaignId, revision, rule, now, readResource });
}

export interface CampaignCheckoutValidationInput {
  campaignId: string;
  revision: number;
  rule: PromotionRule;
  now: number;
}
