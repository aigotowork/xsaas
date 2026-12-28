import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

import type { PromotionPage, PromotionPageInput } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import type { DiscountResource, DiscountResourceStatus, DiscountResourceTerms } from "@xsaas/saas-server/modules/promotion/discounts/resources/model.ts";

export interface DiscountResourceListInput {
  scope?: ProviderScope;
  status?: DiscountResourceStatus;
  kind?: DiscountResourceTerms["kind"];
  desiredState?: DiscountResource["desiredState"];
  page?: PromotionPageInput;
}
/** insert deduplicates scope/request; replace is a version CAS, including lease transitions. */
export interface DiscountResourcesRepo {
  insert(input: { resource: DiscountResource }): Promise<DiscountResource>;
  get(input: { operationId: string }): Promise<DiscountResource | null>;
  getByRequest(input: { scope: ProviderScope; requestKey: string }): Promise<DiscountResource | null>;
  list(input: DiscountResourceListInput): Promise<PromotionPage<DiscountResource>>;
  replace(input: { resource: DiscountResource; expectedVersion: number }): Promise<boolean>;
}
