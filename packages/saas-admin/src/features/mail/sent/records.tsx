/** @aiPurpose Presents metadata-only outbound records and attempt facts with Ant Design. */
"use client";
import { clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Descriptions, Empty, Space, Table, Tag, Typography, type TableColumnsType } from "antd";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { EmailActivityItem, EmailAttemptView, EmailReceipt } from "@xsaas/saas-server/modules/email/index.ts";
import { EMAIL_PROVIDER_CONSOLE_URL } from "@xsaas/saas-server/modules/email/constants.ts";

/** @aiPurpose Lists all seven mail activity types with safe operational links. @aiUsage Pass authorized metadata DTOs and the current effective collection URL. */
export function SentEmailRecords({ items, collectionHref }: { items: EmailActivityItem[]; collectionHref: string }) {
  const t = useMessages(clientAdminMailOutboundMessages);
  const columns: TableColumnsType<EmailActivityItem> = [
    { title: t.createdAt(), key: "createdAt", render: (_value: unknown, item) => <Link href={`${collectionHref}&${new URLSearchParams({ messageId: item.receipt.messageId })}`}>{item.createdAt}</Link> },
    { title: t.type(), key: "type", render: (_value: unknown, item) => t.format(`values.${item.type}`) },
    { title: t.recipient(), dataIndex: "maskedRecipient", key: "recipient" },
    { title: t.submission(), key: "submission", render: (_value: unknown, item) => <Tag color={item.receipt.submission === "unknown" ? "warning" : undefined}>{t.format(`values.${item.receipt.submission}`)}</Tag> },
    { title: t.delivery(), key: "delivery", render: (_value: unknown, item) => t.format(`values.${item.receipt.delivery}`) },
    { title: t.queue(), key: "queue", render: (_value: unknown, item) => t.format(`values.${item.receipt.queue}`) },
    { title: t.operations(), key: "operations", render: (_value: unknown, item) => <Link href={`/admin/mail/operations?${new URLSearchParams({ messageId: item.receipt.messageId, returnTo: `${collectionHref}&${new URLSearchParams({ messageId: item.receipt.messageId })}` })}`}>{t.operations()}</Link> },
  ];
  return <Table<EmailActivityItem> rowKey={(item) => item.receipt.messageId} columns={columns} dataSource={items} pagination={false} scroll={{ x: "max-content" }} locale={{ emptyText: <Empty description={t.empty()} image={Empty.PRESENTED_IMAGE_SIMPLE} /> }} />;
}

/** @aiPurpose Shows durable attempt metadata and provider lookup links. @aiUsage Never pass authentication content or raw provider errors to this component. */
export function EmailReceiptPanel({ receipt, attempts, returnTo }: { receipt: EmailReceipt; attempts: EmailAttemptView[]; returnTo?: string }) {
  const t = useMessages(clientAdminMailOutboundMessages);
  const columns: TableColumnsType<EmailAttemptView> = [
    { title: t.attempts(), dataIndex: "attemptNo", key: "attempt" },
    { title: t.createdAt(), dataIndex: "startedAt", key: "started" },
    { title: t.submission(), key: "outcome", render: (_value: unknown, attempt) => t.format(`values.${attempt.outcome}`) },
    { title: t.failureCode(), dataIndex: "failureCode", key: "failure", render: (value: string | null) => value ?? "—" },
  ];
  return <Space direction="vertical" className="w-full">
    <Alert showIcon type={receipt.submission === "unknown" ? "warning" : "info"} message={receipt.submission === "unknown" ? t.unknown() : t.attempts()} description={<Space direction="vertical">
      <Typography.Text copyable>{receipt.messageId}</Typography.Text>
      <Descriptions size="small" column={1} items={[
        { key: "submission", label: t.submission(), children: t.format(`values.${receipt.submission}`) },
        { key: "delivery", label: t.delivery(), children: t.format(`values.${receipt.delivery}`) },
        { key: "provider", label: t.providerMessageId(), children: receipt.providerMessageId ? <Typography.Text copyable>{receipt.providerMessageId}</Typography.Text> : "—" },
        { key: "failure", label: t.failureCode(), children: receipt.failureCode ?? "—" },
      ]} />
      <Space wrap>
        {/* oxlint-disable-next-line project/no-hardcoded-ui-copy -- Provider brand names retain their official spelling in the external console link. */}
        <Typography.Link href={EMAIL_PROVIDER_CONSOLE_URL} target="_blank" rel="noreferrer">Cloudflare</Typography.Link>
        <Link href={`/admin/mail/operations?${new URLSearchParams({ messageId: receipt.messageId, ...(returnTo ? { returnTo } : {}) })}`}>{t.operations()}</Link>
      </Space>
    </Space>} />
    <Table<EmailAttemptView> rowKey="attemptNo" columns={columns} dataSource={attempts} pagination={false} size="small" scroll={{ x: "max-content" }} />
  </Space>;
}
