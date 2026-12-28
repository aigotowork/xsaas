import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminShellMessages, clientAdminConfigMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Authorize and load safe data for the configuration operations workspace. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";

import { ConfigWorkspace } from "./_components/config-workspace";
import { ConfigFrame } from "./_layouts/config-frame";
import { CONFIG_SECTIONS } from "./sections";

/** @aiPurpose Load safe configuration and request overrides only for the switches section. @aiUsage Called by the selected Admin route loader with locale, URL state and a cancellation signal. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = searchParams;
  const section = CONFIG_SECTIONS.find((candidate) => candidate === query.section) ?? "switches";
  const { diagnostics, resources, features, history } = await browserActionClient.getAdminConfig({ includeOverrides: section === "switches" }, { signal });
  const [t, tAdmin] = await Promise.all([
    getMessages({ locale: contextLocale, module: clientAdminConfigMessages }),
    getMessages({ locale: contextLocale, module: clientAdminShellMessages }),
  ]);

  return (
    <AdminPage title={t.title()} description={t.description()} variant="workbench" breadcrumbs={[
      { href: "/admin", title: tAdmin.admin() },
      { title: t.title() },
    ]}>
      <ConfigFrame>
        <ConfigWorkspace section={section} diagnostics={diagnostics} features={features} history={history} resources={resources} />
      </ConfigFrame>
    </AdminPage>
  );
}

