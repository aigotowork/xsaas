/** @aiPurpose Show immutable feedback facts separately from explicit administration actions. */
"use client";
import { clientAdminFeedbackInboxMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions } from "@ant-design/pro-components";
import { Card, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { FeedbackDetail } from "@xsaas/saas-server/modules/feedback/index.ts";
import { FeedbackHandlingButton } from "./handling-button";

/** @aiPurpose Display submitted text and trusted identity facts. @aiUsage Supply an authorized server read; all authored content stays plain text. */
export function FeedbackDetailPanel({ feedback }: { feedback: FeedbackDetail }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  return <Card title={t.message()} extra={<Tag color={feedback.state === "new" ? "blue" : "default"}>{t.format(feedback.state)}</Tag>}>
    <p className="mb-6 whitespace-pre-wrap break-words">{feedback.message}</p>
    <ProDescriptions column={{ xs: 1, md: 2 }}>
      <ProDescriptions.Item label={t.submitter()}>{feedback.userId ?? t.anonymous()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.contactEmail()}>{feedback.contactEmail ?? t.noEmail()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.source()}>{t.format(feedback.source)}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.sourcePath()}>{feedback.sourcePath ?? "—"}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.locale()}>{feedback.locale}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.createdAt()}>{new Date(feedback.createdAt).toISOString()}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.handledAt()}>{feedback.handledAt ? new Date(feedback.handledAt).toISOString() : "—"}</ProDescriptions.Item>
      <ProDescriptions.Item label={t.handledBy()}>{feedback.handledByUserId ?? "—"}</ProDescriptions.Item>
    </ProDescriptions>
    <FeedbackHandlingButton feedback={feedback} />
  </Card>;
}
