/** @aiPurpose Compose actual server-side commerce searches, source coverage and cursor navigation. */
"use client";
import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Space, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { BillingQueryPage } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import type { FulfillmentQueryRecord, PurchaseQueryRecord, SubscriptionQueryRecord } from "@xsaas/saas-server/modules/billing/queries/commerce-contracts.ts";
import { commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { CommerceFilters } from "./filters";
import { CommerceReadError, CoverageNotice, CursorNavigation } from "./common";
import { FulfillmentsTable } from "./fulfillments-table";
import { PurchasesTable } from "./purchases-table";
import { SubscriptionsTable } from "./subscriptions-table";

interface CollectionState {
  query: Record<string, string>;
  error?: "input" | "read";
}
type CommerceCollectionProps = CollectionState & (
  | { kind: "purchases"; page: BillingQueryPage<PurchaseQueryRecord> | null }
  | { kind: "fulfillments"; page: BillingQueryPage<FulfillmentQueryRecord> | null }
  | { kind: "subscriptions"; page: BillingQueryPage<SubscriptionQueryRecord> | null }
);

/** @aiPurpose Give each collection a real filter/result/return path with explicit stored-fact limits. @aiUsage RSC routes pass authorized serialized pages. */
export function CommerceCollection(props: CommerceCollectionProps) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const { kind, query, page, error } = props;
  const pathname = `/admin/billing/${kind}`;
  const returnTo = commerceHref({ pathname, query });
  return <section className="billing-workspace" aria-label={t.format(kind)}>
    <CommerceFilters kind={kind} pathname={pathname} query={query} />
    {error && <CommerceReadError kind={error} />}
    {page && <>
      <div className="billing-result-toolbar">
        <Space><Typography.Text strong>{t.format(kind)}</Typography.Text><Typography.Text type="secondary">{t.pageCount({ count: page.items.length })}</Typography.Text></Space>
        <CoverageNotice page={page}><Typography.Paragraph>{t.format(`${kind}Help`)}</Typography.Paragraph></CoverageNotice>
      </div>
      {kind === "purchases" && <PurchasesTable items={page.items} returnTo={returnTo} />}
      {kind === "fulfillments" && <FulfillmentsTable items={page.items} returnTo={returnTo} />}
      {kind === "subscriptions" && <SubscriptionsTable items={page.items} returnTo={returnTo} />}
      <CursorNavigation pathname={pathname} query={query} nextCursor={page.nextCursor} count={page.items.length} />
    </>}
  </section>;
}
