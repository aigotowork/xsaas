import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminShellMessages, clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

/** @aiPurpose Host the D1 workbench inside the existing authenticated administration shell. */
import { Suspense } from "react";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";

import { DatabaseInspector } from "./_components/database-inspector";

/** @aiPurpose Load the database dictionary and native Studio capability for this locale. @aiUsage Render only for platform administrators; the query endpoint independently checks every request. */
export async function loadScreen({ locale: contextLocale, signal }: AdminScreenInput) {

  const locale = await Promise.resolve(contextLocale);
  const [{ dictionary, scenarios, schemaGraph, scenarioGraphs }, t, shell] = await Promise.all([
    browserActionClient.getAdminDatabaseWorkspace({ locale }, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminDatabaseMessages }),
    getMessages({ locale: contextLocale, module: clientAdminShellMessages }),
  ]);

  return (
    <>
      <DatabaseInspector dictionary={dictionary} scenarios={scenarios} schemaGraph={schemaGraph} scenarioGraphs={scenarioGraphs}
        title={t.title()} description={t.description()}
        breadcrumbs={[{ href: "/admin", title: shell.admin() }, { title: t.title() }]}
        context={<Suspense fallback={null}><ExternalResourceShortcuts area="database" /></Suspense>} />
    </>
  );
}
