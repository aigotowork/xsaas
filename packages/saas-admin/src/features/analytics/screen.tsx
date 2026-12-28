import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminShellMessages, clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Authorize and load safe local analytics status before composing the analysis and query workspace. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { AnalyticsScreen } from "./analytics-screen";

/** @aiPurpose Load safe analytics evidence through the admitted browser operation. @aiUsage Called by the selected Admin route loader with locale, URL state and a cancellation signal. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const [{ status, resources }, t, shellT] = await Promise.all([
    browserActionClient.getAdminAnalyticsStatus(undefined, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminAnalyticsMessages }),
    getMessages({ locale: contextLocale, module: clientAdminShellMessages }),
  ]);
  return (
    <AdminPage title={t.title()} description={t.description()} variant="workbench" breadcrumbs={[{ title: shellT.admin(), href: "/admin" }, { title: t.title() }]}>
      <><AnalyticsScreen configuration={status.configuration} delivery={status.delivery} resources={resources} /></>
    </AdminPage>
  );
}
