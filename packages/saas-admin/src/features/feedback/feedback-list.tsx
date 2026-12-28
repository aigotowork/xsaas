/** @aiPurpose Present server-paged feedback with URL filters in the administration console. */
"use client";
import { clientAdminFeedbackInboxMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProTable, type ProColumns } from "@ant-design/pro-components";
import { Button, Form, Pagination, Select, Tag } from "antd";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { FeedbackPage, FeedbackSummary, ListFeedbackInput } from "@xsaas/saas-server/modules/feedback/index.ts";
import { listFeedbackSchema } from "@xsaas/saas-server/modules/communications/schemas/feedback.schema.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { feedbackCollectionQuery } from "./navigation";

/** @aiPurpose Filter and open actual feedback records. @aiUsage Pass the authorized RSC page and parsed URL query; pagination reloads server data. */
export function FeedbackList({ page, query }: { page: FeedbackPage; query: ListFeedbackInput }) {
  const t = useMessages(clientAdminFeedbackInboxMessages);
  const router = useRouter();
  const validation = useMessages(clientValidationMessages);
  const form = useForm({ resolver: zodResolver(listFeedbackSchema), defaultValues: query });
  const collectionQuery = feedbackCollectionQuery(query);
  const columns: ProColumns<FeedbackSummary>[] = [
    { title: t.message(), key: "message", render: (_, entry) => <Link href={`/admin/feedback/${entry.id}?${collectionQuery}`} className="break-words">{entry.excerpt}</Link> },
    { title: t.state(), key: "state", render: (_, entry) => <Tag color={entry.state === "new" ? "blue" : "default"}>{t.format(entry.state)}</Tag> },
    { title: t.source(), key: "source", render: (_, entry) => t.format(entry.source) },
    { title: t.createdAt(), key: "createdAt", render: (_, entry) => <time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toISOString()}</time> },
  ];
  function navigate(input: ListFeedbackInput) {
    router.push(`/admin/feedback?${feedbackCollectionQuery(input)}`);
  }
  return <div className="flex min-w-0 flex-col gap-6">
    <Form component={false} layout="vertical">
      <form method="post" onSubmit={form.handleSubmit((input) => navigate({ ...input, page: 1 }))} className="flex flex-wrap items-start gap-4" aria-label={t.filters()}>
        <Controller control={form.control} name="state" render={({ field, fieldState }) => <Form.Item label={t.state()} htmlFor="feedback-state" validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
          <Select id="feedback-state" ref={field.ref} value={field.value ?? ""} onBlur={field.onBlur} onChange={(value: string) => field.onChange(value || undefined)} className="min-w-44" aria-invalid={Boolean(fieldState.error)} options={(["", "new", "handled"] as const).map((value) => ({ value, label: value ? t.format(value) : t.all() }))} />
        </Form.Item>} />
        <Controller control={form.control} name="source" render={({ field, fieldState }) => <Form.Item label={t.source()} htmlFor="feedback-source" validateStatus={fieldState.error ? "error" : undefined} help={fieldState.error?.message ? translateValidationKey(validation.format, fieldState.error.message) : undefined}>
          <Select id="feedback-source" ref={field.ref} value={field.value ?? ""} onBlur={field.onBlur} onChange={(value: string) => field.onChange(value || undefined)} className="min-w-44" aria-invalid={Boolean(fieldState.error)} options={(["", "web_form", "public_api"] as const).map((value) => ({ value, label: value ? t.format(value) : t.all() }))} />
        </Form.Item>} />
        <Button className="mt-7" type="primary" htmlType="submit">{t.applyFilters()}</Button>
      </form>
    </Form>
    <ProTable<FeedbackSummary> rowKey="id" columns={columns} dataSource={page.entries} search={false} options={false} pagination={false} scroll={{ x: "max-content" }} locale={{ emptyText: t.empty() }} />
    <nav aria-label={t.title()}>
      <Pagination current={page.page} pageSize={page.pageSize} total={page.totalCount} showSizeChanger={false} onChange={(pageNumber) => navigate({ ...query, page: pageNumber })} showTotal={(count) => t.page( { page: page.page, count })} />
    </nav>
  </div>;
}
