"use client";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientPromotionCustomerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { promotionCustomerOverviewSchema } from "@xsaas/saas-server/modules/promotion/schemas/promotion-customer.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { createBrowserHttpAction } from "../../../runtime/browser-http-client";
import { useSearchParams } from "../../../runtime/navigation";
import { useHttpRead } from "../../../runtime/use-http-read";
import { HttpResource } from "../../../runtime/product-session";
import { PageErrorState } from "../../feedback/page-error-state";
import { PageHeader } from "../components/page-header";
import { PromotionScreen } from "./promotion-screen";

const readOverview = createBrowserHttpAction({ call: browserActionClient.getMyPromotionOverview });

/** @aiPurpose Read the personal promotion center with independently addressable cursors.
 * @aiUsage Mount at /dashboard/promotions; rendering never grants, redeems or starts checkout. */
export function PromotionsRoute() {
  const locale = useLocale();
  const t = useMessages(clientPromotionCustomerMessages);
  const search = useSearchParams();
  const parsed = promotionCustomerOverviewSchema.safeParse(Object.fromEntries(search));
  const key = search.toString();
  const state = useHttpRead({ key: `promotions:${key}`, workspaceId: null, read: (options) => parsed.success ? readOverview({ query: parsed.data }, options) : Promise.resolve({ serverError: { code: "BAD_REQUEST", message: t.failures.invalid_input() } }) });
  if (!parsed.success) {
    return <PageErrorState message={t.failures.invalid_input()} />;
  }
  return <><PageHeader items={[{ href: "/dashboard", label: t.back() }, { href: "/dashboard/promotions", label: t.title() }]} />
    <HttpResource state={state}>{(data) => <PromotionScreen data={data} page={parsed.data} locale={locale} />}</HttpResource>
  </>;
}
