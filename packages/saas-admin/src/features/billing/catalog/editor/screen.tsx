import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readAdminBillingCatalog } = browserActionClient;

/** @aiPurpose Keep the validated draft workflow reachable from readable catalog details. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { catalogReturnHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { catalogIdentitySchema } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../_components/billing-resource-shortcuts";
import { CatalogEditor } from "../_components/catalog-editor";

/** @aiPurpose Prepare revisions without changing released rules. @aiUsage Catalog editor route. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const query = searchParams;
  const [catalog, t] = await Promise.all([
    readAdminBillingCatalog({}, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminBillingCatalogConsoleMessages }),
  ]);
  const identity = catalogIdentitySchema.safeParse({
    ...query,
    revision:
      typeof query.revision === "string" ? Number(query.revision) : undefined,
  });
  const selected = identity.success
    ? `${identity.data.collection}/${identity.data.id}@${identity.data.revision}`
    : "";
  return (
    <AdminPage variant="editor"
      title={t.draftEditor()}
      breadcrumbs={[{ title: t.title(), href: "/admin/billing/catalog" }, { title: t.draftEditor() }]}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <Link href={catalogReturnHref(query.returnTo)}>{t.backToResults()}</Link>
        <CatalogEditor document={catalog.document} initialSelection={selected} />
      </div>
    </AdminPage>
  );
}
