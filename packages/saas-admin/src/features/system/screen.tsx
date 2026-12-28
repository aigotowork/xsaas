import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminOperationsMessages, clientAdminOperationsSystemMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Gate and compose maintenance capabilities with cache availability warnings. */
import { getMessages } from "@xsaas/i18n/translator.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";

import { ZonePurgeMissingAlert } from "@xsaas/saas-admin/features/_components/zone-purge-missing-alert.tsx";
import { SystemActions } from "./_components/system-actions";

/** @aiPurpose Present supported system maintenance operations. @aiUsage Render inside the admin shell with independent authorization. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  // Sequential on purpose: the guard runs before the read it guards.
  const [availability, t, tAdmin] = await Promise.all([
    browserActionClient.getAdminSystemAvailability(undefined, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsSystemMessages }),
    getMessages({ locale: contextLocale, module: clientAdminOperationsMessages }),
  ]);

  return (
    <AdminPage
      title={t.title()}
      description={t.description()}
      breadcrumbs={[{ href: "/admin", title: tAdmin.admin() }, { title: t.title() }]}
      variant="workbench"
    >
      <div className="flex flex-col gap-6">
        {!availability.purgeCloudflareCdnCache && <ZonePurgeMissingAlert />}
        <SystemActions availability={availability} />
        <p>
          {t.apiHelp.rich( {
            api: (chunks) => <Link href="/admin/api" className="underline underline-offset-4">{chunks}</Link>,
          })}
        </p>
      </div>
    </AdminPage>
  );
}
