import { rethrowAdminAdmission } from "@xsaas/saas-admin/runtime/errors.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";
const { readConsoleSubscriptions } = browserActionClient;

/** @aiPurpose Load source-aware native and legacy subscription records for staff. */
import { getMessages } from "@xsaas/i18n/translator.ts";

import { commerceSearch, commerceSubscriptionQuery } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { CommerceCollection } from "../_components/commerce/collection";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { BillingResourceShortcuts } from "../_components/billing-resource-shortcuts";

/** @aiPurpose Filter subscriptions without claiming legacy provider or purchase relationships. @aiUsage Staff subscription collection. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = commerceSearch({ query: searchParams });
  const t = await getMessages({ locale: contextLocale, module: clientAdminBillingCommerceConsoleMessages });
  let page: Awaited<ReturnType<typeof readConsoleSubscriptions>> | null = null;
  let error: "input" | "read" | undefined;
  try {
    page = await readConsoleSubscriptions(commerceSubscriptionQuery(query), { signal });
  } catch (cause) {
    rethrowAdminAdmission(cause);
    error = (cause instanceof z.ZodError) ? "input" : "read";
  }
  return <AdminPage variant="list" title={t.subscriptions()}><div className="billing-workspace">
        <BillingResourceShortcuts />
    <CommerceCollection kind="subscriptions" query={query} page={page} error={error} />
  </div></AdminPage>;
}
