import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminFeedbackInboxMessages, clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Inspect an immutable publication and its command without per-recipient read analytics. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";

import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { isAdminError } from "@xsaas/saas-admin/runtime/errors.ts";
import { NotificationFrame } from "../_layouts/notification-frame";
import { NotificationDetail } from "../_components/notification-detail";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { notificationCollectionQuery } from "../navigation";
import { feedbackReturnHref } from "../../feedback/navigation";

/** @aiPurpose Render published content and its stable request facts. @aiUsage Live admin detail route. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {
  const { notificationId } = params;
  const query = searchParams;
  const notification = await browserActionClient.adminInspectNotification({ params: { notificationId } }, { signal }).catch((error: unknown) => {
    if (isAdminError({ error, code: "notification_not_found" })) {
      notFound();
    }
    throw error;
  });
  const [t, feedback] = await Promise.all([getMessages({ locale: contextLocale, module: clientNotificationsMessages }), getMessages({ locale: contextLocale, module: clientAdminFeedbackInboxMessages })]);
  const collectionQuery = notificationCollectionQuery({ userId: typeof query.userId === "string" ? query.userId : undefined, cursor: typeof query.cursor === "string" ? query.cursor : undefined });
  const collectionHref = `/admin/notifications${collectionQuery.size ? `?${collectionQuery}` : ""}`;
  const feedbackHref = feedbackReturnHref(typeof query.returnTo === "string" ? query.returnTo : undefined);
  const returnTo = feedbackHref ?? collectionHref;
  const backLabel = feedbackHref ? feedback.back() : t.back();
  return (
    <AdminPage title={t.inspect()} variant="detail" breadcrumbs={[{ title: t.adminTitle(), href: collectionHref }, { title: t.inspect() }]} extra={<Link href={returnTo}>{backLabel}</Link>}>
    <NotificationFrame>
      <NotificationDetail notification={notification} />
    </NotificationFrame>
    </AdminPage>
  );
}
