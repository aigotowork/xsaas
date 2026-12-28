import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminFeedbackInboxMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Authorize and load the feedback administration directory on the server. */
import { notFound } from "@xsaas/saas-admin/runtime/errors.ts";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { adminFeedbackListQuerySchema } from "@xsaas/saas-server/modules/api/schemas/feedback.schema.ts";
import { FeedbackList } from "./feedback-list";

/** @aiPurpose Load a bounded, filtered feedback page. @aiUsage Framework route; the console provider belongs to the enclosing admin layout. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const rawQuery = searchParams;
  const parsed = adminFeedbackListQuerySchema.safeParse(Object.fromEntries(Object.entries(rawQuery).filter(([, value]) => value !== "")));
  if (!parsed.success) {
    notFound();
  }
  const query = parsed.data;
  const [t, page] = await Promise.all([getMessages({ locale: contextLocale, module: clientAdminFeedbackInboxMessages }), browserActionClient.getAdminFeedbackPage(query, { signal })]);
  return <AdminPage title={t.title()} description={t.description()} variant="list" breadcrumbs={[{ title: t.title() }]}>
    <FeedbackList key={`${query.state}:${query.source}:${query.page}:${query.pageSize}`} query={query} page={page} />
  </AdminPage>;
}
