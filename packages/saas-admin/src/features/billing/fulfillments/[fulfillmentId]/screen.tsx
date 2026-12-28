import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
/** @aiPurpose Open an exact fulfillment from global search, a purchase period or a review queue. */
import { loadFulfillmentInvestigation } from "../../_components/commerce/fulfillment-investigation";

/** @aiPurpose Inspect and recover the original fulfillment identity. @aiUsage Staff platform detail deep link. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal, actor }: AdminScreenInput) {
  const input = params;
  const query = searchParams;
  return loadFulfillmentInvestigation({ fulfillmentId: input.fulfillmentId, searchParams: query, pathname: `/admin/billing/fulfillments/${encodeURIComponent(input.fulfillmentId)}`, locale: contextLocale, actor, signal });
}
