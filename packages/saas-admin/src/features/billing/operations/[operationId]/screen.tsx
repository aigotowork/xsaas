import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsoleOperation } = browserActionClient;

/** @aiPurpose Resolve an exact operation with independently bounded source and process evidence. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";

import { operationReturnHref } from "@xsaas/saas-server/modules/administration/billing/console/assets-navigation.ts";
import { maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { BILLING_QUERY_CURSOR_MAX_LENGTH } from "@xsaas/saas-server/modules/billing/queries/contracts.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../_components/billing-resource-shortcuts";
import { OperationDetailConsole } from "../_components/operation-detail-console";

/** @aiPurpose Load retained consumption facts for a platform administrator. @aiUsage Platform operation detail deep link. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const { operationId } = params;
  const query = searchParams;
  const cursors = (z.object({ allocationsCursor: (maxString(BILLING_QUERY_CURSOR_MAX_LENGTH)).optional(),
    eventsCursor: (maxString(BILLING_QUERY_CURSOR_MAX_LENGTH)).optional(), ledgerCursor: (maxString(BILLING_QUERY_CURSOR_MAX_LENGTH)).optional() })).parse(query);
  const detail = await readConsoleOperation({ input: { scope: { kind: "platform" }, operationId }, ...cursors }, { signal });
  if (!detail) {
    notFound();
  }
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingAssetsConsoleMessages });
  return (
    <AdminPage variant="detail"
      title={t.operationDetail()}
      description={<span className="break-all font-mono text-xs">{operationId}</span>}
      breadcrumbs={[{ title: t.operationsTitle(), href: "/admin/billing/operations" }, { title: operationId }]}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <OperationDetailConsole detail={detail} returnTo={operationReturnHref(query.returnTo ?? query.back)} cursors={cursors} />
      </div>
    </AdminPage>
  );
}
