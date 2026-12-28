/** @aiPurpose Present immutable notification facts and escaped content with Ant Design. */
"use client";
import { clientNotificationsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Card, Descriptions, Flex, Tag, Typography, type DescriptionsProps } from "antd";

import { useFormatter, useMessages } from "@xsaas/i18n/client.ts";
import type { AdminNotification } from "@xsaas/saas-server/modules/notifications/index.ts";

/** @aiPurpose Inspect command facts without exposing individual reading analytics. @aiUsage Authorized server route supplies the immutable publication DTO. */
export function NotificationDetail({ notification }: { notification: AdminNotification }) {
  const t = useMessages(clientNotificationsMessages);
  const format = useFormatter();
  const recipients = notification.recipients;
  const items: DescriptionsProps["items"] = [
    { key: "id", label: t.notificationId(), children: notification.notificationId },
    { key: "requestKey", label: t.requestKey(), children: notification.requestKey },
    { key: "requestedAt", label: t.requestedAt(), children: format.dateTime(new Date(notification.requestedAt), { dateStyle: "medium", timeStyle: "short" }) },
    { key: "publishedAt", label: t.publishedAt(), children: format.dateTime(new Date(notification.publishedAt), { dateStyle: "medium", timeStyle: "short" }) },
    { key: "expiresAt", label: t.expiresAt(), children: format.dateTime(new Date(notification.expiresAt), { dateStyle: "medium", timeStyle: "short" }) },
    { key: "recipients", label: t.recipients(), children: t.format(recipients.type) },
    { key: "recipientCount", label: t.recipientCount(), children: notification.recipientCount },
    { key: "source", label: t.source(), children: notification.sourceNamespace },
    { key: "sourceLocale", label: t.sourceLocale(), children: notification.content.sourceLocale },
    ...(recipients.type === "user" ? [{ key: "user", label: t.userId(), children: recipients.userId }] : []),
    ...(recipients.type === "team" ? [{ key: "team", label: t.teamId(), children: recipients.teamId }] : []),
    ...(notification.actorUserId ? [{ key: "actor", label: t.actor(), children: notification.actorUserId }] : []),
  ];
  return <Flex vertical gap="large">
    <Card title={t.details()}>
      <Descriptions column={{ xs: 1, sm: 2 }} items={items} styles={{ content: { overflowWrap: "anywhere" } }} />
    </Card>
    {notification.content.variants.map((variant) => <Card key={variant.locale}
      title={<Typography.Text style={{ whiteSpace: "normal", overflowWrap: "anywhere" }}>{variant.title}</Typography.Text>}
      extra={<Tag>{variant.locale}</Tag>}>
      <Typography.Paragraph style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere" }}>{variant.body}</Typography.Paragraph>
    </Card>)}
  </Flex>;
}
