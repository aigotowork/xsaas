"use client";

import { Button, Flex, Form, Input, Select } from "antd";
import { Controller, useForm } from "react-hook-form";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";

/** @aiPurpose Render customer key filters within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CustomerKeyFilters({ query, onFilter }: { query: AdminCustomerApiKeyQuery; onFilter: (filters: CustomerKeyFiltersInput) => void }) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const form = useForm<CustomerKeyFiltersInput>({ defaultValues: query });
  const statuses = query.view === "history" ? ["all", "revoked", "expired"] as const : ["all", "active", "expired"] as const;
  return <form method="post" onSubmit={form.handleSubmit(onFilter)}>
    <Form component={false} layout="vertical">
      <Flex wrap gap="small" align="end">
        {(["query", "userId", "teamId"] as const).map((name) => <Controller key={name} name={name} control={form.control} render={({ field }) =>
          <Form.Item label={t.format(name)} htmlFor={`key-filter-${name}`}><Input {...field} id={`key-filter-${name}`} maxLength={ID_MAX_LENGTH} allowClear /></Form.Item>} />)}
        <Controller name="status" control={form.control} render={({ field }) => <Form.Item label={t.status()} htmlFor="key-filter-status">
          <Select {...field} id="key-filter-status" options={statuses.map((value) => ({ value, label: t.format(`statuses.${value}`) }))} />
        </Form.Item>} />
        <Form.Item><Flex gap="small"><Button htmlType="submit" type="primary">{t.filter()}</Button><Button onClick={() => {
          const filters: CustomerKeyFiltersInput = { query: "", userId: "", teamId: "", status: "all" };
          form.reset(filters); onFilter(filters);
        }}>{t.reset()}</Button></Flex></Form.Item>
      </Flex>
    </Form>
  </form>;
}

interface CustomerKeyFiltersInput {
  query: string;
  userId: string;
  teamId: string;
  status: AdminCustomerApiKeyQuery["status"];
}
