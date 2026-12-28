/** @aiPurpose Render credential reach with the existing audience-aware scope summary. */
"use client";
import { clientApiScopeSummaryMessages, clientApiScopesMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Collapse, Descriptions, Typography } from "antd";
import { useFormatter, useMessages } from "@xsaas/i18n/client.ts";
import { API_SCOPES, compareByCatalogOrder, isApiScope } from "@xsaas/saas-server/runtime/operation/scopes.ts";
import { summarizeApiScopes } from "@xsaas/saas-server/runtime/operation/scope-summary.ts";

/** @aiPurpose Disclose exact scopes without duplicating scope rules. @aiUsage Pass internal descriptions from the server or a public credential’s audience. */
export function AdminCredentialScopes({ scopes, teamId, descriptions }: { scopes: string[]; teamId?: string | null; descriptions?: Record<string, string> }) {
  const t = useMessages(clientApiScopeSummaryMessages);
  const scopeT = useMessages(clientApiScopesMessages);
  const formatter = useFormatter();
  const summary = summarizeApiScopes({ scopes, teamId });
  const resources = formatter.list(summary.resources.map((resource) => {
    const key = resource as Parameters<typeof t.resources.format>[0];
    return t.resources.format.has(key) ? t.resources.format(key) : resource;
  }));
  const headline = summary.isFullAccess ? t.fullAccess() : summary.resources.length === 0 ? t.noAccess()
    : t.format(summary.isReadOnly ? "readOnlyAccess" : "partialAccess", { resources });
  return <Collapse size="small" items={[{
    key: "scopes", label: `${headline} · ${t.scopeCount( { count: summary.scopeCount })}`,
    children: <Descriptions column={1} size="small" items={[...scopes].sort(compareByCatalogOrder).map((scope) => ({
      key: scope,
      label: <Typography.Text code copyable>{scope}</Typography.Text>,
      children: descriptions?.[scope] ?? (isApiScope(scope) ? (scopeT.format.has(scope) ? scopeT.format(scope) : API_SCOPES[scope].description) : scope),
    }))} />,
  }]} />;
}
