import { browserActionClient } from "@xsaas/app/generated/browser/client.ts";
import type { AdminScreenInput } from "@xsaas/saas-admin/composition/contracts.ts";

import { clientAdminMailInboxMessages, clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { AdminPage } from "@xsaas/saas-admin/features/_layouts/admin-page.layout.tsx";
import { Button, Space } from "antd";
import { localizedPathname } from "@xsaas/i18n/localized-pathname.ts";
import { EMAIL_ACTIVITY_WINDOW_MS, EMAIL_PAGE_MAX_SIZE } from "@xsaas/saas-server/modules/email/constants.ts";
import { emailActivityTypeSchema, emailDeliverySchema, emailSubmissionSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { timestampString, maxString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { SentEmailFilters } from "./filters";
import { EmailReceiptPanel, SentEmailRecords } from "./records";
import { Suspense } from "react";
import { useAdminRead } from "@xsaas/saas-admin/runtime/use-admin-read.ts";
import { MailFrame } from "../_layouts/mail-frame";

/** @aiPurpose Lists all seven mail activity types and attempt facts. @aiUsage A messageId query opens a receipt without exposing prepared transactional content. */
export async function loadScreen({ searchParams, locale: contextLocale, signal }: AdminScreenInput) {

  const query = searchParams;
  const locale = contextLocale;
  const [t, inbox] = await Promise.all([getMessages({ locale, module: clientAdminMailOutboundMessages }), getMessages({ locale, module: clientAdminMailInboxMessages })]);
  const parsed = sentQuerySchema.parse(query);
  const createdBefore = parsed.createdBefore ?? new Date().toISOString();
  const filters = { cursor: parsed.cursor ?? null, limit: EMAIL_PAGE_MAX_SIZE, type: parsed.type ?? null, submission: parsed.submission ?? null,
    delivery: parsed.delivery ?? null, createdAfter: parsed.createdAfter ?? new Date(Date.parse(createdBefore) - EMAIL_ACTIVITY_WINDOW_MS).toISOString(), createdBefore };
  const activity = await browserActionClient.adminListMailActivity({ query: { ...filters, limit: String(filters.limit) } }, { signal });
  const next = new URLSearchParams({ createdAfter: filters.createdAfter, createdBefore: filters.createdBefore });
  if (filters.type) {
    next.set("type", filters.type);
  }
  if (filters.submission) {
    next.set("submission", filters.submission);
  }
  if (filters.delivery) {
    next.set("delivery", filters.delivery);
  }
  if (parsed.cursor) {
    next.set("cursor", parsed.cursor);
  }
  const collectionHref = `/admin/mail/sent?${next}`;
  const receiptQuery = new URLSearchParams(next);
  if (parsed.messageId) {
    receiptQuery.set("messageId", parsed.messageId);
  }
  const returnTo = `/admin/mail/sent?${receiptQuery}`;
  const nextQuery = new URLSearchParams(next);
  if (activity.nextCursor) {
    nextQuery.set("cursor", activity.nextCursor);
  }
  return <AdminPage title={t.sent()} variant="list" breadcrumbs={[{ title: t.title(), href: "/admin/mail" }, { title: t.sent() }]} extra={<Space wrap>
    <Button type="primary" href={localizedPathname({ pathname: `/admin/mail/compose?${new URLSearchParams({ returnTo })}`, locale })}>{t.compose()}</Button>
    <Button href={localizedPathname({ pathname: `/admin/mail/operations?${new URLSearchParams({ returnTo })}`, locale })}>{t.operations()}</Button>
  </Space>}>
    <MailFrame navigation={<nav className="flex flex-wrap gap-2" aria-label={inbox.collections()}>
      <Button href={localizedPathname({ pathname: "/admin/mail", locale })}>{inbox.inbox()}</Button>
      <Button type="primary" aria-current="page" href={localizedPathname({ pathname: "/admin/mail/sent", locale })}>{t.sent()}</Button>
    </nav>} filters={<><SentEmailFilters /></>}>
      {parsed.messageId && <Suspense fallback={<p>{t.attempts()}</p>}><EmailReceiptDetails messageId={parsed.messageId} returnTo={returnTo} /></Suspense>}
      <SentEmailRecords items={activity.items} collectionHref={collectionHref} />
      {activity.nextCursor && <Link href={`/admin/mail/sent?${nextQuery}`}>{t.next()}</Link>}
    </MailFrame>
  </AdminPage>;
}

function EmailReceiptDetails({ messageId, returnTo }: { messageId: string; returnTo: string }) {
  const [receipt, attempts] = useAdminRead({
    key: ["mail-receipt", messageId],
    read: (signal) => Promise.all([
      browserActionClient.adminGetMailReceipt({ params: { messageId } }, { signal }),
      browserActionClient.adminGetMailAttempts({ params: { messageId } }, { signal }),
    ]),
  });
  return <EmailReceiptPanel receipt={receipt} attempts={attempts.items} returnTo={returnTo} />;
}

const sentQuerySchema = z.object({
  cursor: (maxString(512)).optional(), messageId: idField().optional(),
  type: emailActivityTypeSchema.optional(), submission: emailSubmissionSchema.optional(), delivery: emailDeliverySchema.optional(),
  createdAfter: (maxString(40).check(timestampString())).optional(), createdBefore: (maxString(40).check(timestampString())).optional(),
});
