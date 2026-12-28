"use client";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Flex, Tabs, Tag } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link, useRouter } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { AdminCustomerApiKey, AdminCustomerApiKeyWorkspace } from "@xsaas/saas-server/modules/account/administration/index.ts";
import type { AdminCustomerApiKeyQuery } from "@xsaas/saas-server/modules/identity/schemas/admin-customer-api-key.schema.ts";
import { CustomerKeyLayout } from "../_layouts/customer-key-layout";
import { customerKeyPath } from "../query";
import { CustomerKeyAudit } from "./customer-key-audit";
import { RevokeCustomerApiKeyDialog } from "../../_components/api-keys/revoke-customer-api-key-dialog";
import { CustomerKeyFilters } from "./customer-key-filters";
import { CustomerKeyResults } from "./customer-key-results";

/** @aiPurpose Render customer key workbench within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CustomerKeyWorkbench({ query, workspace, invalid }: {
  query: AdminCustomerApiKeyQuery;
  workspace: AdminCustomerApiKeyWorkspace | null;
  invalid: boolean;
}) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const router = useRouter();
  const [pending, setPending] = useState<AdminCustomerApiKey | null>(null);
  const [revoked, setRevoked] = useState(false);
  function navigate(changes: Partial<AdminCustomerApiKeyQuery>) {
    router.push(customerKeyPath({ query, changes }));
  }
  return <CustomerKeyLayout controls={<Flex vertical gap="small">
    <Flex wrap gap="small">
      <Tag>{t.format(`feature.${workspace?.featureState ?? "unavailable"}`)}</Tag>
      <Link href="/admin/config?section=switches">{t.configuration()}</Link>
      <Link href="/admin/api">{t.internalKeys()}</Link>
      <Button onClick={() => router.refresh()}>{t.refresh()}</Button>
    </Flex>
    {workspace?.featureState !== "enabled" ? <Alert showIcon type={workspace?.featureState === "disabled" ? "warning" : "error"}
      message={t.format(workspace?.featureState === "disabled" ? "disabled" : "featureUnavailable")} /> : null}
    {revoked ? <Alert type="success" role="status" showIcon message={t.revokedSuccess()} /> : null}
    <Tabs activeKey={query.view} items={[{ key: "keys", label: t.currentKeys() }, { key: "history", label: t.history() }]}
      onChange={(view) => navigate({ view: view === "history" ? "history" : "keys", page: 1, status: "all", keyId: undefined, auditPage: 1 })} />
    <CustomerKeyFilters key={`${query.view}:${query.userId}:${query.teamId}:${query.query}:${query.status}`} query={query}
      onFilter={(filters) => navigate({ ...filters, page: 1, keyId: undefined, auditPage: 1 })} />
  </Flex>} results={<CustomerKeyResults query={query} workspace={workspace} invalid={invalid} navigate={navigate} onRevoke={setPending} />}
    detail={<>
      {workspace?.audit ? <CustomerKeyAudit audit={workspace.audit} onClose={() => navigate({ keyId: undefined, auditPage: 1 })} onPage={(auditPage) => navigate({ auditPage })} /> : null}
      {pending ? <RevokeCustomerApiKeyDialog key={pending.id} apiKey={pending} onCancel={() => setPending(null)} onRevoked={() => {
        setPending(null); setRevoked(true); router.refresh();
      }} /> : null}
    </>} />;
}

