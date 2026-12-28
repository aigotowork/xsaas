import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCatalogConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readCatalogDetail } = browserActionClient;

/** @aiPurpose Resolve a fixed catalog version with readable rules and relationships. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";

import { catalogReturnHref } from "@xsaas/saas-server/modules/administration/billing/console/catalog-navigation.ts";
import { catalogIdentitySchema } from "@xsaas/saas-server/modules/billing/schemas/catalog-console.schema.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../../../../_components/billing-resource-shortcuts";
import { CatalogDetail } from "../../../_components/catalog-detail";

/** @aiPurpose Keep unknown catalog identities missing. @aiUsage Fixed-version detail deep link. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const input = params;
  const query = searchParams;
  const locale = contextLocale;
  const parsed = catalogIdentitySchema.safeParse({
    ...input,
    revision: Number(input.revision),
  });
  if (!parsed.success) {
    notFound();
  }
  const detail = await readCatalogDetail({ locale, identity: parsed.data }, { signal });
  if (!detail) {
    notFound();
  }
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingCatalogConsoleMessages });
  return (
    <AdminPage variant="detail"
      title={detail.entry.name}
      breadcrumbs={[{ title: t.title(), href: "/admin/billing/catalog" }, { title: detail.entry.name }]}
      description={`${detail.entry.id}@${detail.entry.revision}`}
    >
      <div className="flex min-w-0 flex-col gap-6">
        <BillingResourceShortcuts />
        <CatalogDetail
          detail={detail}
          returnTo={catalogReturnHref(query.returnTo)}
          locale={locale}
        />
      </div>
    </AdminPage>
  );
}
