/** @aiPurpose Keeps mail activity filters in the URL and refreshes server data. */
"use client";
import { clientAdminMailOutboundMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { parseAsString, useQueryStates } from "nuqs";
import { Select, Space, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { emailActivityTypeSchema, emailDeliverySchema, emailSubmissionSchema } from "@xsaas/saas-server/modules/communications/schemas/email.schema.ts";

/** @aiPurpose Filters metadata without putting message content in URLs. @aiUsage Render alongside the server activity list within the localized admin route. */
export function SentEmailFilters() {
  const t = useMessages(clientAdminMailOutboundMessages);
  const [filters, setFilters] = useQueryStates({ type: parseAsString, submission: parseAsString, delivery: parseAsString, cursor: parseAsString, messageId: parseAsString }, { shallow: false });
  const fields = [
    { name: "type", options: emailActivityTypeSchema.options },
    { name: "submission", options: emailSubmissionSchema.options },
    { name: "delivery", options: emailDeliverySchema.options },
  ] as const;
  return <Space wrap align="start">{fields.map((field) => <Space key={field.name} direction="vertical">
    <Typography.Text id={`mail-${field.name}`}>{t.format(field.name)}</Typography.Text>
    <Select aria-labelledby={`mail-${field.name}`} className="min-w-44" allowClear value={filters[field.name]} placeholder={t.all()}
      options={field.options.map((value) => ({ value, label: t.format(`values.${value}`) }))}
      onChange={(value: string | undefined) => { void setFilters({ [field.name]: value ?? null, cursor: null, messageId: null }); }} />
  </Space>)}</Space>;
}
