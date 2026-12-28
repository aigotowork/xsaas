import { minMaxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField } from "../../../contracts/schemas/fields";
import { DISCOUNT_RESOURCE_LIMITS } from "@xsaas/saas-server/modules/promotion/discounts/resources/limits.ts";

export const checkoutDiscountSelectionSchema = z.strictObject({
  code: minMaxString({ min: 1, max: DISCOUNT_RESOURCE_LIMITS.codeLength }).optional(),
  campaignId: idField().optional(),
  ruleKey: idField().optional(),
});
