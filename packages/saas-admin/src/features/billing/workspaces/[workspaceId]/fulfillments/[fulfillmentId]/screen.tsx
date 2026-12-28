import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";
/** @aiPurpose Retain workspace fulfillment deep links while sharing the commerce investigation and retry flow. */
import { commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { loadFulfillmentInvestigation } from "../../../../_components/commerce/fulfillment-investigation";

/** @aiPurpose Constrain the original effect to its workspace and preserve resource and return context. @aiUsage Existing grant/history contextual links. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal, actor }: AdminScreenInput) {
  const input = params;
  const query = searchParams;
  const returnQuery: Record<string, string> = { view: "fulfillments" };
  for (const key of ["resourceKind", "resourceId"]) {
    const value = query[key];
    if (typeof value === "string") {
      returnQuery[key] = value;
    }
  }
  return loadFulfillmentInvestigation({ fulfillmentId: input.fulfillmentId,
    searchParams: { ...query, workspaceId: input.workspaceId, scope: query.resourceKind || query.resourceId ? "target" : "workspace", includeResources: "true", returnTo: query.returnTo ?? commerceHref({ pathname: `/admin/billing/workspaces/${encodeURIComponent(input.workspaceId)}`, query: returnQuery }) },
    pathname: `/admin/billing/workspaces/${encodeURIComponent(input.workspaceId)}/fulfillments/${encodeURIComponent(input.fulfillmentId)}`, locale: contextLocale, actor, signal });
}
