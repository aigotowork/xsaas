import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsolePurchases } = browserActionClient;

/** @aiPurpose Authorize and load a bounded server-side purchase investigation. */
import { getMessages } from "@xsaas/i18n/translator.ts";

import { commercePurchaseQuery, commerceSearch } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { CommerceCollection } from "../_components/commerce/collection";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";

/** @aiPurpose Search purchases by customer, fixed version and provider identity. @aiUsage Staff purchases entry; all active filters remain in the URL. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = commerceSearch({ query: searchParams });
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingCommerceConsoleMessages });
  let page: Awaited<ReturnType<typeof readConsolePurchases>> | null = null;
  let error: "input" | "read" | undefined;
  try {
    page = await readConsolePurchases(commercePurchaseQuery(query), { signal });
  } catch (cause) {
    rethrowAdminAdmission(cause);
    error = (cause instanceof z.ZodError) ? "input" : "read";
  }
  return <AdminPage variant="list" title={t.purchases()}><div className="billing-workspace">
        <BillingResourceShortcuts />
    <CommerceCollection kind="purchases" query={query} page={page} error={error} />
  </div></AdminPage>;
}
