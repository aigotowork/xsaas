import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminMailInboxMessages, clientAdminMailOperationsMessages, clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Compose the authorized support inbox with distinct collections, filters and actions. */
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Button, Empty, Space } from "antd";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { MailInboxTable } from "./inbox-table";
import { MailFrame } from "./_layouts/mail-frame";

/** @aiPurpose Read a native cursor page of support conversations. @aiUsage The route retains authorization and query state on the server. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = searchParams;
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const attentionOnly = query.attention === "1";
  const collectionQuery = new URLSearchParams({ ...(cursor ? { cursor } : {}), ...(attentionOnly ? { attention: "1" } : {}) });
  const returnTo = `/admin/mail${collectionQuery.size ? `?${collectionQuery}` : ""}`;
  const [page, t, tOutbound, tOperations, locale] = await Promise.all([
    browserActionClient.adminListMail({ query: { cursor: cursor ?? null, limit: "25", attentionOnly: attentionOnly ? "true" : "false" } }, { signal }),
    getMessages({ locale: contextLocale, module: clientAdminMailInboxMessages }), getMessages({ locale: contextLocale, module: clientAdminMailOutboundMessages }), getMessages({ locale: contextLocale, module: clientAdminMailOperationsMessages }), Promise.resolve(contextLocale),
  ]);
  return (
    <AdminPage title={t.title()} description={t.description()} variant="list" breadcrumbs={[{ title: t.title() }]} extra={<Space wrap>
      <Button type="primary" href={localizedPathname({ pathname: `/admin/mail/compose?${new URLSearchParams({ returnTo })}`, locale })}>{tOutbound.compose()}</Button>
      <Button href={localizedPathname({ pathname: `/admin/mail/operations?${new URLSearchParams({ returnTo })}`, locale })}>{tOperations.title()}</Button>
    </Space>}>
      <MailFrame navigation={<nav className="flex flex-wrap gap-2" aria-label={t.collections()}>
          <Button type="primary" aria-current="page" href={localizedPathname({ pathname: "/admin/mail", locale })}>{t.inbox()}</Button>
          <Button href={localizedPathname({ pathname: "/admin/mail/sent", locale })}>{tOutbound.sent()}</Button>
        </nav>} filters={<nav className="flex flex-wrap gap-2" aria-label={t.filters()}>
          <Button type={attentionOnly ? "default" : "primary"} href={localizedPathname({ pathname: "/admin/mail", locale })}>{t.all()}</Button>
          <Button type={attentionOnly ? "primary" : "default"} href={localizedPathname({ pathname: "/admin/mail?attention=1", locale })}>{t.attention()}</Button>
        </nav>}>
        {page.items.length === 0 ? <Empty description={t.empty()} /> : (
          <MailInboxTable items={page.items} locale={locale} returnTo={returnTo} labels={{
            subject: t.subject(), contact: t.contact(), activity: t.activity(),
            noSubject: t.noSubject(), unknownContact: t.unknownContact(),
          }} />
        )}
        {page.nextCursor && <Button className="self-start" href={localizedPathname({ pathname: `/admin/mail?${new URLSearchParams({ cursor: page.nextCursor, ...(attentionOnly ? { attention: "1" } : {}) })}`, locale })}>{t.next()}</Button>}
      </MailFrame>
    </AdminPage>
  );
}
