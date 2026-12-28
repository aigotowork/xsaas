"use client";

import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientBillingPlatformMessages, clientDashboardWorkspaceMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import { selectWorkspace } from "@xsaas/saas-server/modules/workspaces/policy/index.ts";
import { TEAM_PERMISSIONS } from "@xsaas/saas-server/modules/teams/policy/team-roles.ts";
import { Alert, AlertDescription } from "@xsaas/ui/components/feedback/alert.tsx";
import { createBrowserHttpAction } from "../../../../runtime/browser-http-client";
import { useSearchParams, Link } from "../../../../runtime/navigation";
import { useSessionStore } from "../../../../runtime/state/session";
import { useHttpRead } from "../../../../runtime/use-http-read";
import { HttpResource } from "../../../../runtime/product-session";
import { PageErrorState } from "../../../feedback/page-error-state";
import { PageHeader } from "../../components/page-header";
import { HistoryLayout } from "./layouts/history-layout";
import { BillingHistorySummary, BillingUsageHistory, BillingCommerceHistory } from "./history-view";
import { PromotionOrderFacts } from "./promotion-order-facts";
import { parseHistorySearch } from "./history-query";

async function readHistory({ parsed, options }: { parsed: NonNullable<ReturnType<typeof parseHistorySearch>>; options?: { signal?: AbortSignal } }) {
  const { filters, cursors, target } = parsed;
  const params = { teamId: target.workspaceId };
  const resource = { resourceKind: filters.resourceKind, resourceId: filters.resourceId };
  const [team, summary, usage, events, purchases, fulfillments, catalog] = await Promise.all([
    browserActionClient.getTeam({ params }, options),
    browserActionClient.getBillingEntitlements({ params, query: resource }, options),
    browserActionClient.listBillingUsage({ params, query: filters }, options),
    filters.operationId ? browserActionClient.listBillingEvents({ params, query: { ...filters, cursor: cursors.eventCursor } }, options) : Promise.resolve(null),
    browserActionClient.listBillingPurchases({ params, query: { ...resource, cursor: cursors.purchaseCursor } }, options),
    browserActionClient.listBillingFulfillments({ params, query: { ...resource, cursor: cursors.fulfillmentCursor } }, options),
    browserActionClient.getBillingCatalogOffers({ teamId: target.workspaceId }, options),
  ]);
  return { team, summary, usage, events, purchases, fulfillments, catalog };
}
const readHistoryAction = createBrowserHttpAction({ call: (input: { parsed: NonNullable<ReturnType<typeof parseHistorySearch>> }, options?: { signal?: AbortSignal }) => readHistory({ ...input, options }) });

/** @aiPurpose Inspect workspace entitlements, usage, checkout and durable reward facts through HTTP.
 * @aiUsage Mount at /dashboard/billing/history; explicit workspaceId and independent cursors remain in the URL. */
export function HistoryScreen() {
  const search = useSearchParams();
  const session = useSessionStore((state) => state.session);
  const t = useMessages(clientBillingPlatformMessages);
  const selected = selectWorkspace({ teams: session?.teams ?? [], selectedTeamId: session?.selectedTeam });
  const workspaceId = search.get("workspaceId") ?? selected?.id;
  const workspace = session?.teams?.find((team) => team.id === workspaceId);
  if (!workspaceId || !workspace?.permissions.includes(TEAM_PERMISSIONS.ACCESS_BILLING)) {
    return <PageErrorState message={t.noPermission()} />;
  }
  return <HistoryRead workspaceId={workspaceId} search={search} />;
}

function HistoryRead({ workspaceId, search }: { workspaceId: string; search: URLSearchParams }) {
  const t = useMessages(clientBillingPlatformMessages);
  const parsed = parseHistorySearch({ workspaceId, search });
  const state = useHttpRead({ key: `history:${workspaceId}:${search}`, workspaceId, read: (options) => parsed ? readHistoryAction({ parsed }, options) : Promise.resolve({ serverError: { code: "BAD_REQUEST", message: t.errorInvalidFilters() } }) });
  if (!parsed) {
    return <HistoryNotice workspaceId={workspaceId} message={t.errorInvalidFilters()} />;
  }
  if (state.error && ["BAD_REQUEST", "NOT_FOUND", "FORBIDDEN"].includes(state.errorCode ?? "")) {
    return <HistoryNotice workspaceId={workspaceId} message={state.error} />;
  }
  return <HttpResource state={state}>{(data) => <HistoryView data={data} parsed={parsed} />}</HttpResource>;
}

function HistoryNotice({ workspaceId, message }: { workspaceId: string; message: string }) {
  const t = useMessages(clientBillingPlatformMessages);
  const historyPath = workspaceHistoryPath(workspaceId);
  const header = <PageHeader items={[{ href: "/dashboard/billing", label: t.backToBilling() }, { href: historyPath, label: t.title() }]} />;
  return <>
    {header}
    <div className="container mx-auto flex flex-col gap-4 px-5 py-8">
      <Alert><AlertDescription>{message}</AlertDescription></Alert>
      <Link href={historyPath}>{t.reset()}</Link>
    </div>
  </>;
}

function HistoryView({ data, parsed }: { data: Awaited<ReturnType<typeof readHistory>>; parsed: NonNullable<ReturnType<typeof parseHistorySearch>> }) {
  const locale = useLocale();
  const t = useMessages(clientBillingPlatformMessages);
  const tWorkspace = useMessages(clientDashboardWorkspaceMessages);
  const { target, normalized: query } = parsed;
  const { team, summary, usage, events, purchases, fulfillments, catalog } = data;
  const workspaceName = team.kind === "personal" ? tWorkspace.personalName() : team.name;
  const billingPath = team.kind === "personal" ? "/dashboard/billing" : `/dashboard/teams/${team.slug}/billing`;
  const historyPath = workspaceHistoryPath(target.workspaceId);
  const header = <PageHeader items={[{ href: billingPath, label: t.backToBilling() }, { href: historyPath, label: t.title() }]} />;
  const summaryContent = <>
    {!summary.enabled && <Alert><AlertDescription>{t.disabled()}</AlertDescription></Alert>}
    <BillingHistorySummary summary={summary} workspaceName={workspaceName} locale={locale} />
  </>;
  const commerce = <>
    <BillingCommerceHistory target={target} purchases={purchases} fulfillments={fulfillments} query={query} locale={locale} offers={catalog.offers} />
    <PromotionOrderFacts purchases={purchases} locale={locale} />
    <Link href={historyPath}>{t.reset()}</Link>
  </>;
  return <HistoryLayout header={header} summary={summaryContent} commerce={commerce}>
    <BillingUsageHistory target={target} usage={usage} events={events} query={query} locale={locale} />
  </HistoryLayout>;
}

function workspaceHistoryPath(workspaceId: string): string {
  return `/dashboard/billing/history?workspaceId=${encodeURIComponent(workspaceId)}`;
}
