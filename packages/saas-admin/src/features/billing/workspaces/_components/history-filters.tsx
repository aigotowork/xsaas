/** @aiPurpose Submit workspace history filters through their existing bounded URL contract. */
"use client";
import { clientAdminBillingMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProForm, ProFormSelect, ProFormText } from "@ant-design/pro-components";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { billingHistoryHref } from "@xsaas/saas-server/modules/administration/billing/history.ts";
import { billingHistorySchema, type BillingAdminHistoryInput } from "@xsaas/saas-server/modules/billing/schemas/billing-admin.schema.ts";

/** @aiPurpose Keep filtering separate from cursor paging and staff mutations. @aiUsage The workspace RSC supplies the current parsed history scope. */
export function BillingHistoryFilters({ workspaceId, input }: { workspaceId: string; input: BillingAdminHistoryInput }) {
  const t = useMessages(clientAdminBillingMessages);
  const router = useRouter();
  return (
    <ProForm<HistoryFilterValues> key={billingHistoryHref({ workspaceId, input })} layout="inline" method="post"
      initialValues={{ resourceKind: input.resourceKind, resourceId: input.resourceId, state: input.state, status: input.status, type: input.type, operationId: input.operationId,
        from: dateInput(input.from), until: dateInput(input.until) }}
      submitter={{ resetButtonProps: false, searchConfig: { submitText: t.filter() } }}
      onFinish={async (values) => {
        const query = new URLSearchParams({ view: input.view });
        for (const [key, value] of Object.entries(values)) {
          if (typeof value === "string" && value !== "") {
            query.set(key, value);
          }
        }
        router.push(`/admin/billing/workspaces/${encodeURIComponent(workspaceId)}?${query}`);
        return true;
      }}>
      <ProFormText name="resourceKind" label={t.resourceKind()} fieldProps={{ maxLength: 128 }} />
      <ProFormText name="resourceId" label={t.resourceId()} fieldProps={{ maxLength: 128 }} />
      {input.view === "operations" && <ProFormSelect name="state" label={t.status()} options={billingHistorySchema.shape.state.unwrap().options.map((value) => ({ value, label: t.format(value) }))} />}
      {input.view === "fulfillments" && <ProFormSelect name="status" label={t.status()} options={billingHistorySchema.shape.status.unwrap().options.map((value) => ({ value, label: t.format(value) }))} />}
      {input.view === "events" && <ProFormText name="type" label={t.eventType()} fieldProps={{ maxLength: 128 }} />}
      {["operations", "events", "ledger"].includes(input.view) && <ProFormText name="operationId" label={t.operationId()} fieldProps={{ maxLength: 128 }} />}
      {input.view !== "balances" && <>
        <ProFormText name="from" label={t.from()} fieldProps={{ type: "datetime-local" }} />
        <ProFormText name="until" label={t.until()} fieldProps={{ type: "datetime-local" }} />
      </>}
    </ProForm>
  );
}

function dateInput(value: number | undefined): string {
  return value === undefined ? "" : new Date(value).toISOString().slice(0, 16);
}

interface HistoryFilterValues extends Omit<BillingAdminHistoryInput, "from" | "until" | "cursor" | "view"> {
  from?: string;
  until?: string;
}
