import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsoleOperation } = browserActionClient;

/** @aiPurpose Inspect original scoped consumption with full structured allocation and process evidence. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";

import { parseBillingHistoryQuery, billingHistoryHref } from "@xsaas/saas-server/modules/administration/billing/history.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../../../_components/billing-resource-shortcuts";
import { OperationDetailConsole } from "../../../../operations/_components/operation-detail-console";

/** @aiPurpose Resolve the exact historical operation scope and preserve workspace filters. @aiUsage Existing workspace operation deep links. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const { workspaceId, operationId } = params;
  const query = searchParams;
  const filters = parseBillingHistoryQuery(query);
  const target = { workspaceId, ...(filters.resourceKind && filters.resourceId ? { resource: { kind: filters.resourceKind, id: filters.resourceId } } : {}) };
  const detail = await readConsoleOperation({ input: { scope: { kind: "target", target }, operationId } }, { signal });
  if (!detail) {
    notFound();
  }
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingAssetsConsoleMessages });
  return (
    <AdminPage variant="detail"
      title={t.operationDetail()}
      description={<span className="break-all font-mono text-xs">{operationId}</span>}
      breadcrumbs={[{ title: t.assetsTitle(), href: "/admin/billing/workspaces" }, { title: workspaceId, href: billingHistoryHref({ workspaceId, input: { ...filters, view: "operations" } }) }, { title: operationId }]}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <OperationDetailConsole detail={detail} returnTo={billingHistoryHref({ workspaceId, input: { ...filters, view: "operations" } })} cursors={{}} />
      </div>
    </AdminPage>
  );
}
