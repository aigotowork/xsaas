/** @aiPurpose Present support conversations with cursor-scope return links. */
"use client";

import { Table, type TableColumnsType } from "antd";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { EmailInboxItem } from "@xsaas/saas-server/modules/email/index.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Open a conversation while retaining its collection scope. @aiUsage Supply the authorized page, display locale and current inbox URL. */
export function MailInboxTable({ items, locale, labels, returnTo }: MailInboxTableProps) {
  const columns: TableColumnsType<EmailInboxItem> = [
    { key: "subject", title: labels.subject, render: (_, item) => <Link href={`/admin/mail/${item.conversationId}?${new URLSearchParams({ returnTo })}`}>{item.subject ?? labels.noSubject}</Link> },
    { key: "contact", title: labels.contact, render: (_, item) => item.externalAddress ?? labels.unknownContact },
    { key: "activity", title: labels.activity, render: (_, item) => <time dateTime={item.lastActivityAt}>{formatDateTime(item.lastActivityAt, locale)}</time> },
  ];
  return <Table<EmailInboxItem> aria-label={labels.subject} rowKey="conversationId" dataSource={items} columns={columns} pagination={false} scroll={{ x: true }} size="small" />;
}

interface MailInboxTableProps {
  items: EmailInboxItem[];
  locale: Locale;
  returnTo: string;
  labels: { subject: string; contact: string; activity: string; noSubject: string; unknownContact: string };
}
