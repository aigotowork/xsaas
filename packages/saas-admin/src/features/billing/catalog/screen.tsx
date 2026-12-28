import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readCatalogCollection } = browserActionClient;

/** @aiPurpose Enter readable full-catalog search backed by immutable definitions and live readiness. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { parseCatalogQuery } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";
import { CatalogCollection } from "./_components/catalog-collection";

/** @aiPurpose Load the authorized collection and bounded URL scope. @aiUsage Billing catalog route. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const locale = contextLocale;
  const query = searchParams;
  const t = await getMessages({ locale, module: clientAdminBillingCatalogConsoleMessages });
  const view = await readCatalogCollection({
    locale,
    query: parseCatalogQuery(query),
  }, { signal });
  return (
    <AdminPage variant="list"
      title={t.title()}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <CatalogCollection view={view} />
      </div>
    </AdminPage>
  );
}
