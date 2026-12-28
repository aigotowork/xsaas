import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingAssetsConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsoleOperations } = browserActionClient;

/** @aiPurpose Search platform consumption with explicit scope and bounded URL filters. */

import { parseOperationQuery } from "@xsaas/saas-server/modules/administration/billing/console/assets-navigation.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";
import { OperationsConsole } from "./_components/operations-console";

/** @aiPurpose Load a real operation page for the staff console. @aiUsage Platform consumption route. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const input = parseOperationQuery(searchParams);
  const page = await readConsoleOperations(input, { signal });
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingAssetsConsoleMessages });
  return (
    <AdminPage variant="list"
      title={t.operationsTitle()}>
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <OperationsConsole input={input} page={page} />
      </div>
    </AdminPage>
  );
}
