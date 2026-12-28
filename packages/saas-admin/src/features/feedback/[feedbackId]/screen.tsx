import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminFeedbackInboxMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Load feedback details and independently paged contact history with live administration authorization. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";

import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { adminFeedbackContactsQuerySchema, adminFeedbackListQuerySchema } from "@xsaas/saas-server/modules/api/schemas/feedback.schema.ts";
import { DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";

import { FeedbackDetailPanel } from "../detail-panel";
import { FeedbackContactPanel } from "../contact-panel";
import { feedbackCollectionQuery } from "../navigation";

/** @aiPurpose Read original feedback and contact facts on the server. @aiUsage Framework route; client panels use the enclosing administration provider. */
export async function loadScreen({ params, searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const { feedbackId } = params;
  const t = await getMessages({ locale: contextLocale, module: clientAdminFeedbackInboxMessages });
  const { contactPage, ...collection } = searchParams;
  const query = adminFeedbackContactsQuerySchema.safeParse({ page: contactPage });
  const listQuery = adminFeedbackListQuerySchema.safeParse(collection);
  if (!query.success || !listQuery.success) {
    notFound();
  }
  const { feedback, contacts } = await browserActionClient.getAdminFeedbackDetail({ feedbackId, page: query.data.page, pageSize: DEFAULT_ADMIN_TABLE_PAGE_SIZE }, { signal });
  const collectionQuery = feedbackCollectionQuery(listQuery.data).toString();
  const returnTo = `/admin/feedback?${collectionQuery}`;
  return <AdminPage title={t.detail()} variant="detail" breadcrumbs={[{ href: returnTo, title: t.title() }, { title: t.detail() }]} extra={<Link href={returnTo}>{t.back()}</Link>}>
    <div className="flex min-w-0 flex-col gap-6">
      <FeedbackDetailPanel feedback={feedback} />
      <FeedbackContactPanel feedback={feedback} contacts={contacts} collectionQuery={collectionQuery} />
    </div>
  </AdminPage>;
}
