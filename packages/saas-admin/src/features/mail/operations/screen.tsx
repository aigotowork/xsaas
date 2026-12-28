import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminMailOperationsMessages, clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Loads authorized local email diagnostics for the administrator operations surface. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Suspense } from "react";
import { ExternalResourceShortcuts } from "@xsaas/saas-admin/features/_components/console/external-resource-shortcuts.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { EmailWorkForm } from "./email-work-form";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { mailReturnHref } from "../navigation";
import { MailFrame } from "../_layouts/mail-frame";

/** @aiPurpose Inspect local readiness and recover original stored work. @aiUsage The route keeps external resource contributions and server authorization intact. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = searchParams;
  const [diagnostics, t, mail] = await Promise.all([browserActionClient.adminGetMailDiagnostics({}, { signal }), getMessages({ locale: contextLocale, module: clientAdminMailOperationsMessages }), getMessages({ locale: contextLocale, module: clientAdminMailOutboundMessages })]);
  const returnTo = mailReturnHref(typeof query.returnTo === "string" ? query.returnTo : undefined);
  const messageId = typeof query.messageId === "string" ? query.messageId : "";
  return (
    <AdminPage title={t.title()} description={t.description()} variant="workbench" breadcrumbs={[{ href: "/admin/mail", title: mail.title() }, { title: t.title() }]} extra={<Link href={returnTo}>{mail.back()}</Link>}>
      <MailFrame>
        <Suspense fallback={null}><ExternalResourceShortcuts area="mail" /></Suspense>
        <EmailWorkForm key={messageId} messageId={messageId} diagnostics={diagnostics} />
      </MailFrame>
    </AdminPage>
  );
}
