import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readCatalogBindings } = browserActionClient;

/** @aiPurpose Inspect real environment readiness and retained provider mappings. */
import { getMessages } from "@xsaas/i18n/translator.ts";

import { catalogReturnHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../_components/billing-resource-shortcuts";
import { CatalogBindings } from "../_components/catalog-bindings";

/** @aiPurpose Explain binding readiness without provider writes. @aiUsage Catalog bindings route. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const locale = contextLocale;
  const query = searchParams;
  const t = await getMessages({ locale, module: clientAdminBillingCatalogConsoleMessages });
  const view = await readCatalogBindings({ locale: locale }, { signal });
  return (
    <AdminPage variant="workbench"
      title={t.bindings()}
      breadcrumbs={[{ title: t.title(), href: "/admin/billing/catalog" }, { title: t.bindings() }]}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <CatalogBindings
          view={view}
          returnTo={catalogReturnHref(query.returnTo)}
        />
      </div>
    </AdminPage>
  );
}
