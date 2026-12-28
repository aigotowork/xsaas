/** @aiPurpose Apply domain filters through URL navigation and reset collection cursors when filters change. */
"use client";
import { clientAdminBillingCommerceConsoleMessages, type ClientAdminBillingCommerceConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProFormSelect, ProFormText } from "@ant-design/pro-components";
import "../billing-console.css";
import { BillingQueryFilter } from "../query-filter";
import { renderBillingFilterCollapse } from "../filter-collapse";
import { useMessages } from "@xsaas/i18n/client.ts";
import { useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import { EMAIL_MAX_LENGTH, ID_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { commerceHref } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { fulfillmentQuerySchema, purchaseQuerySchema } from "@xsaas/saas-server/modules/billing/schemas/console/commerce.ts";

/** @aiPurpose Search complete server-side commerce populations with explicit scope and UTC time semantics. @aiUsage Collection pages; detail pages use kind=detail for their shared date window. */
export function CommerceFilters({ kind, pathname, query }: {
  kind: CommerceFilterKind;
  pathname: string;
  query: Record<string, string>;
}) {
  const t = useMessages(clientAdminBillingCommerceConsoleMessages);
  const router = useRouter();
  return <BillingQueryFilter<Record<string, string>> className="billing-filters" defaultCollapsed collapseRender={renderBillingFilterCollapse} showHiddenNum onReset={() => router.push(pathname)} key={commerceHref({ pathname, query })} method="post" layout="vertical" initialValues={initialCommerceFilters(query)}
    submitter={{ searchConfig: { submitText: t.search(), resetText: t.reset() } }}
    onFinish={async (values) => {
      const next = { ...query };
      for (const [key, value] of Object.entries(values)) {
        if (typeof value === "string" && value !== "") {
          next[key] = value;
        } else {
          delete next[key];
        }
      }
      for (const key of ["cursor", "paymentCursor", "fulfillmentCursor", "attemptCursor"]) {
        delete next[key];
      }
      router.push(commerceHref({ pathname, query: next }));
      return true;
    }}>
    {commerceIdentityFields({ kind, t })}
    <ProFormText name="from" label={t.from()} fieldProps={{ maxLength: 40 }} />
    <ProFormText name="until" label={t.until()} fieldProps={{ maxLength: 40 }} />
    {kind !== "detail" && commerceScopeFields(t)}
    {commerceDefinitionFields({ kind, t })}
  </BillingQueryFilter>;
}

function initialCommerceFilters(query: Record<string, string>) {
  const scope = query.resourceKind || query.resourceId ? "target" : query.workspaceId ? "workspace" : "platform";
  return { scope, mode: "test", ...query };
}

function commerceIdentityFields({ kind, t }: { kind: CommerceFilterKind; t: ClientAdminBillingCommerceConsoleMessages }) {
  switch (kind) {
    case "purchases":
      return [
        <ProFormText key="actorEmail" name="actorEmail" label={t.actorEmail()} fieldProps={{ type: "email", maxLength: EMAIL_MAX_LENGTH }} />,
        <ProFormText key="memberEmail" name="memberEmail" label={t.memberEmail()} fieldProps={{ type: "email", maxLength: EMAIL_MAX_LENGTH }} />,
        <ProFormText key="purchaseId" name="purchaseId" label={t.purchaseId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
        <ProFormSelect key="status" name="status" label={t.status()} options={purchaseQuerySchema.shape.status.unwrap().options.map((value) => ({ value, label: t.state({ value }) }))} />,
      ];
    case "subscriptions":
      return [
        <ProFormSelect key="source" name="source" label={t.source()} options={[{ value: "all", label: t.allSources() }, { value: "native", label: t.native() }, { value: "legacy", label: t.legacy() }]} />,
        <ProFormText key="subscriptionId" name="subscriptionId" label={t.subscriptionId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
        <ProFormText key="customerId" name="customerId" label={t.customerId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
        <ProFormText key="status" name="status" label={t.status()} fieldProps={{ maxLength: 50 }} />,
      ];
    case "fulfillments":
      return [
        <ProFormText key="fulfillmentId" name="fulfillmentId" label={t.fulfillmentId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
        <ProFormText key="sourceId" name="sourceId" label={t.sourceId()} fieldProps={{ maxLength: 4096 }} />,
        <ProFormSelect key="sourceKind" name="sourceKind" label={t.source()} options={[{ value: "purchase", label: t.purchase() }, { value: "admin", label: t.manual() }]} />,
        <ProFormText key="code" name="code" label={t.code()} fieldProps={{ maxLength: 128 }} />,
        <ProFormSelect key="status" name="status" label={t.status()} options={fulfillmentQuerySchema.shape.status.unwrap().options.map((value) => ({ value, label: t.state({ value }) }))} />,
        <ProFormSelect key="timeField" name="timeField" label={t.timeField()} options={(["createdAt", "dueAt", "updatedAt"] as const).map((value) => ({ value, label: t.format(value) }))} />,
      ];
    case "detail":
      return [];
  }
}

function commerceScopeFields(t: ClientAdminBillingCommerceConsoleMessages) {
  return [
    <ProFormSelect key="scope" name="scope" label={t.scope()} options={[{ value: "platform", label: t.platform() }, { value: "workspace", label: t.workspace() }, { value: "target", label: t.exactTarget() }]} />,
    <ProFormText key="workspaceId" name="workspaceId" label={t.workspaceId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
    <ProFormSelect key="includeResources" name="includeResources" label={t.includeResources()} options={[{ value: "false", label: t.no() }, { value: "true", label: t.yes() }]} />,
    <ProFormText key="resourceKind" name="resourceKind" label={t.resourceKind()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
    <ProFormText key="resourceId" name="resourceId" label={t.resourceId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
  ];
}

function commerceDefinitionFields({ kind, t }: { kind: CommerceFilterKind; t: ClientAdminBillingCommerceConsoleMessages }) {
  switch (kind) {
    case "purchases":
      return [
        <ProFormText key="productId" name="productId" label={t.productId()} fieldProps={{ maxLength: 128 }} />,
        <ProFormText key="productRevision" name="productRevision" label={t.revision()} fieldProps={{ inputMode: "numeric", maxLength: 10 }} />,
        <ProFormText key="accountId" name="accountId" label={t.accountId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
        <ProFormSelect key="mode" name="mode" label={t.mode()} options={[{ value: "test", label: t.test() }, { value: "live", label: t.live() }]} />,
        <ProFormSelect key="providerKind" name="providerKind" label={t.providerKind()} options={purchaseQuerySchema.shape.provider.unwrap().shape.kind.options.map((value) => ({ value, label: t.providerObject({ value }) }))} />,
        <ProFormText key="providerId" name="providerId" label={t.providerId()} fieldProps={{ maxLength: ID_MAX_LENGTH }} />,
      ];
    case "fulfillments":
      return [
        <ProFormText key="packageId" name="packageId" label={t.packageId()} fieldProps={{ maxLength: 128 }} />,
        <ProFormText key="packageRevision" name="packageRevision" label={t.revision()} fieldProps={{ inputMode: "numeric", maxLength: 10 }} />,
        <ProFormText key="effectId" name="effectId" label={t.effectId()} fieldProps={{ maxLength: 128 }} />,
      ];
    default:
      return [];
  }
}

type CommerceFilterKind = "purchases" | "subscriptions" | "fulfillments" | "detail";
