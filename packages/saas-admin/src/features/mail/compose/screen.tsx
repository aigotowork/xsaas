import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Provides the administrator's new support contact route. */
import { EmailComposer } from "../_components/email-composer";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { mailReturnHref } from "../navigation";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { emailString, z } from "@xsaas/saas-server/contracts/validation.ts";

/** @aiPurpose Opens a validated external, user or inbound reply draft. @aiUsage The page and its actions both require administrator access. */
export async function loadScreen({ searchParams, locale: contextLocale, actor }: AdminScreenInput) {
  const query = searchParams;
  const t = await getMessages({ locale: contextLocale, module: clientAdminMailOutboundMessages });
  const parsed = (z.object({ userId: idField().optional(), inboundMessageId: idField().optional(), address: emailString().optional() })).safeParse(query);
  const context = parsed.success ? parsed.data : {};
  const returnTo = mailReturnHref(typeof query.returnTo === "string" ? query.returnTo : undefined);
  return <AdminPage title={t.compose()} variant="editor" breadcrumbs={[{ title: t.title(), href: "/admin/mail" }, { title: t.compose() }]} extra={<Link href={returnTo}>{t.back()}</Link>}>
    <EmailComposer key={`${actor.userId}:${context.inboundMessageId ?? context.userId ?? context.address ?? ""}`} actorUserId={actor.userId} userId={context.userId} inboundMessageId={context.inboundMessageId} address={context.address} />
  </AdminPage>;
}
