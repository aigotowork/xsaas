/** @aiPurpose Render completed publications with Ant Design while keeping native cursor navigation. */
"use client";
import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Card, Empty, Flex, Table, Tag, Typography, type TableColumnsType } from "antd";

import { useFormatter, useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminNotification } from "@xsaas/saas-server/modules/notifications/index.ts";
import { notificationCollectionQuery } from "../navigation";

/** @aiPurpose Inspect immutable publication history without offset pagination. @aiUsage Authorized RSC passes a bounded native page; no client data fetching. */
export function NotificationRecords({ items, nextCursor, fixedUserId, cursor }: {
  items: AdminNotification[];
  nextCursor: string | null;
  fixedUserId?: string;
  cursor?: string;
}) {
  const t = useMessages(clientNotificationsMessages);
  const locale = useLocale();
  const format = useFormatter();
  const router = useRouter();
  const collectionQuery = notificationCollectionQuery({ userId: fixedUserId, cursor });
  const columns: TableColumnsType<AdminNotification> = [
    { key: "title", title: t.notificationTitle(), width: 280, render: (_, notification) => {
      const content = notification.content.variants.find((variant) => variant.locale === locale)
        ?? notification.content.variants.find((variant) => variant.locale === notification.content.sourceLocale);
      return <span style={{ overflowWrap: "anywhere" }}>{content?.title}</span>;
    } },
    { key: "recipients", title: t.recipients(), width: 160, render: (_, notification) => <Tag>{t.format(notification.recipients.type)}</Tag> },
    { dataIndex: "recipientCount", title: t.recipientCount(), width: 120 },
    { key: "publishedAt", title: t.publishedAt(), width: 200, render: (_, notification) => <time dateTime={notification.publishedAt}>
      {format.dateTime(new Date(notification.publishedAt), { dateStyle: "medium", timeStyle: "short" })}
    </time> },
    { key: "details", title: t.details(), width: 100, render: (_, notification) => <Link
      href={`/admin/notifications/${encodeURIComponent(notification.notificationId)}${collectionQuery.size ? `?${collectionQuery}` : ""}`}>{t.details()}</Link> },
  ];
  return <Card title={t.records()}>
    <Flex vertical gap="middle">
      <Table<AdminNotification> aria-label={t.records()} columns={columns} dataSource={items}
        rowKey="notificationId" pagination={false} scroll={{ x: 860 }}
        locale={{ emptyText: <Empty description={<>
          <Typography.Paragraph>{t.noRecords()}</Typography.Paragraph>
          <Typography.Text type="secondary">{t.noRecordsHelp()}</Typography.Text>
        </>} /> }} />
      {nextCursor && <Button onClick={() => router.push(
        `/admin/notifications?cursor=${encodeURIComponent(nextCursor)}${fixedUserId ? `&userId=${encodeURIComponent(fixedUserId)}` : ""}`,
      )}>{t.next()}</Button>}
    </Flex>
  </Card>;
}
