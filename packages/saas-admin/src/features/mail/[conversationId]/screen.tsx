import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminMailInboxMessages, clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose a support conversation and restore the originating inbox query. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Button } from "antd";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { MailMessage } from "./mail-message";
import { MailFrame } from "../_layouts/mail-frame";
import { mailReturnHref } from "../navigation";

/** @aiPurpose Show bounded messages without conflating submission and delivery. @aiUsage Server route; each message retains its own content and reply eligibility. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const { conversationId } = params;
  const query = searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const returnTo = mailReturnHref(typeof query.returnTo === "string" ? query.returnTo : undefined);
  const conversationHref = `/admin/mail/${conversationId}?${new URLSearchParams({ ...(cursor ? { cursor } : {}), returnTo })}`;
  const [page, t, mail] = await Promise.all([
    browserActionClient.adminGetMailConversation({ params: { conversationId }, query: { cursor: cursor ?? null, limit: "25" } }, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminMailInboxMessages }),
    getMessages({ locale: contextLocale, module: clientAdminMailOutboundMessages }),
  ]);
  const locale = contextLocale;
  return (
    <AdminPage title={t.conversation()} variant="detail" breadcrumbs={[{ href: "/admin/mail", title: t.title() }, { title: t.conversation() }]} extra={<Button href={localizedPathname({ pathname: returnTo, locale })}>{mail.back()}</Button>}>
      <MailFrame>
        {page.items.length === 0 && <p className="text-muted-foreground">{t.emptyConversation()}</p>}
        {page.items.map((message) => <MailMessage key={message.messageId} message={message} returnTo={conversationHref} />)}
        {page.nextCursor && <Button className="self-start" href={localizedPathname({ pathname: `/admin/mail/${conversationId}?${new URLSearchParams({ cursor: page.nextCursor, returnTo })}`, locale })}>{t.next()}</Button>}
      </MailFrame>
    </AdminPage>
  );
}
