/** @aiPurpose Submit staff query filters as URL state with a fresh cursor and explicit UTC window. */
"use client";
import { clientAdminBillingWorkbenchConsoleMessages, type ClientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProFormSelect, ProFormText } from "@ant-design/pro-components";
import "../_components/billing-console.css";
import { BillingQueryFilter } from "../_components/query-filter";
import { renderBillingFilterCollapse } from "../_components/filter-collapse";
import { ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { BILLING_EXCEPTION_CATEGORIES } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import { workbenchHref, type WorkbenchSearchParams } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";

/** @aiPurpose Edit only server-supported filters. @aiUsage Staff exception, event and review collections. */
export function WorkbenchFilters({
  mode,
  query,
}: {
  mode: "exceptions" | "audit" | "reviews";
  query: WorkbenchSearchParams;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const router = useRouter();
  const path =
    mode === "audit"
      ? "/admin/billing/audit"
      : mode === "reviews"
        ? "/admin/billing/audit/reviews"
        : "/admin/billing";
  const fields = { maxLength: ID_MAX_LENGTH };
  const values = Object.fromEntries(
    Object.entries(query).filter(
      (entry): entry is [string, string] => typeof entry[1] === "string",
    ),
  );
  return (
    <BillingQueryFilter<Record<string, string>>
      className="billing-filters"
      layout="vertical"
      labelWrap
      initialValues={values}
      defaultCollapsed
      collapseRender={renderBillingFilterCollapse}
      submitter={{
        searchConfig: { submitText: t.apply(), resetText: t.reset() },
      }}
      onReset={() => router.push(path)}
      onFinish={(input) => {
        router.push(
          workbenchHref({
            path,
            query: input,
            changes: { cursor: undefined, observedAt: undefined },
          }),
        );
        return Promise.resolve(true);
      }}
    >
      {mode === "exceptions" && (
        <ProFormSelect
          name="category"
          label={t.category()}
          options={BILLING_EXCEPTION_CATEGORIES.map((value) => ({
            value,
            label: t.format(value),
          }))}
          allowClear={false}
        />
      )}
      <ProFormSelect
        name="scope"
        label={t.scope()}
        options={(["platform", "workspace", "target"] as const).map(
          (value) => ({ value, label: t.format(value) }),
        )}
        allowClear={false}
      />
      <ProFormText
        name="workspaceId"
        label={t.workspaceId()}
        fieldProps={fields}
      />
      <ProFormSelect
        name="includeResources"
        label={t.includeResources()}
        options={[
          { value: "false", label: t.no() },
          { value: "true", label: t.yes() },
        ]}
      />
      <ProFormText
        name="resourceKind"
        label={t.resourceKind()}
        fieldProps={fields}
      />
      <ProFormText
        name="resourceId"
        label={t.resourceId()}
        fieldProps={fields}
      />
      <ProFormText
        name="from"
        label={t.from()}
        fieldProps={{ maxLength: 40 }}
      />
      <ProFormText
        name="until"
        label={t.until()}
        fieldProps={{ maxLength: 40 }}
      />
      {mode !== "exceptions" && (
        <ProFormText name="actorId" label={t.actorId()} fieldProps={fields} />
      )}
      {mode === "audit" && auditFilterFields(t)}
      {mode === "reviews" && reviewFilterFields(t)}
    </BillingQueryFilter>
  );
}

function auditFilterFields(t: ClientAdminBillingWorkbenchConsoleMessages) {
  const fields = { maxLength: ID_MAX_LENGTH };
  return [
    <ProFormSelect key="timeField" name="timeField" label={t.timeField()} allowClear={false}
      options={(["recorded", "occurred"] as const).map((value) => ({ value, label: t.format(value) }))} />,
    <ProFormSelect key="actorKind" name="actorKind" label={t.actorKind()}
      options={(["user", "system", "provider"] as const).map((value) => ({ value, label: t.format(value) }))} />,
    <ProFormText key="action" name="action" label={t.action()} fieldProps={fields} />,
    <ProFormText key="sourceId" name="sourceId" label={t.sourceId()} fieldProps={fields} />,
    <ProFormSelect key="objectKind" name="objectKind" label={t.subjectKind()}
      options={(["operation", "fulfillment", "grant"] as const).map((value) => ({ value, label: t.format(value) }))} />,
    <ProFormText key="objectId" name="objectId" label={t.subjectId()} fieldProps={fields} />,
    <ProFormSelect key="outcome" name="outcome" label={t.outcome()}
      options={(["usage", "grant", "balance", "declined", "payment", "fulfillment"] as const).map((value) => ({ value, label: t.format(value) }))} />,
  ];
}

function reviewFilterFields(t: ClientAdminBillingWorkbenchConsoleMessages) {
  const fields = { maxLength: ID_MAX_LENGTH };
  return [
    <ProFormSelect key="decision" name="decision" label={t.decision()}
      options={(["follow_up", "escalated", "checked"] as const).map((value) => ({ value, label: t.format(value) }))} />,
    <ProFormSelect key="subjectKind" name="subjectKind" label={t.subjectKind()}
      options={(["fulfillment", "payment", "operation"] as const).map((value) => ({ value, label: t.format(value) }))} />,
    <ProFormText key="subjectId" name="subjectId" label={t.subjectId()} fieldProps={fields} />,
  ];
}
