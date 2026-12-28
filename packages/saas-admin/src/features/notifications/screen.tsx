import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Connect notification publication and immutable records to live admin services. */
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { NotificationCommand } from "@xsaas/saas-server/modules/notifications/index.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { NotificationComposer } from "./_components/notification-composer";
import { NotificationRecords } from "./_components/notification-records";
import { NotificationFrame } from "./_layouts/notification-frame";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";

/** @aiPurpose Publish and inspect notifications without bypassing live authorization. @aiUsage userId fixes the contextual user audience; cursor pages completed records. */
export async function loadScreen({ searchParams, locale: contextLocale, signal, actor }: AdminScreenInput) {
  const query = searchParams;
  const locale = contextLocale;
  const t = await getMessages({ locale, module: clientNotificationsMessages });
  const fixedUserId = query.userId === undefined ? undefined : idField().parse(query.userId);
  const cursor = typeof query.cursor === "string" ? query.cursor : undefined;
  const page = await browserActionClient.adminListNotifications({ query: { cursor } }, { signal });
  const command: NotificationCommand = {
    requestKey: createRandomId(),
    requestedAt: new Date().toISOString(),
    recipients: { type: "user", userId: fixedUserId ?? "" },
    category: fixedUserId ? "account" : "system",
    content: { sourceLocale: locale, variants: [{ locale, title: "", body: "" }] },
  };
  const storageKey = `notification-draft:${actor.userId}:${locale}:${fixedUserId ?? "all"}`;
  return (
    <AdminPage title={t.adminTitle()} description={t.adminDescription()} variant="workbench" breadcrumbs={[{ title: t.adminTitle() }]}>
    <NotificationFrame>
      <NotificationComposer key={storageKey} initialCommand={command} fixedUserId={fixedUserId} storageKey={storageKey} cursor={cursor} />
      <NotificationRecords items={page.items} nextCursor={page.nextCursor} fixedUserId={fixedUserId} cursor={cursor} />
    </NotificationFrame>
    </AdminPage>
  );
}
