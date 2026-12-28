/** @aiPurpose Present copyable internal endpoints and authenticated OpenAPI usage. */
"use client";
import { clientAdminOperationsApiMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Descriptions, Typography } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { AdminApiEndpoints } from "./create-admin-api-key-dialog";

/** @aiPurpose Identify the internal REST and MCP addresses. @aiUsage Receive endpoint values from the authenticated server page. */
export function AdminApiEndpointsCard({ endpoints }: { endpoints: AdminApiEndpoints }) {
  const t = useMessages(clientAdminOperationsApiMessages);
  return <Card styles={{ title: { whiteSpace: "normal" } }} title={t.endpointsTitle()}>
    <Descriptions column={1} items={Object.entries(endpoints).map(([key, url]) => ({ key, label: key.toUpperCase(), children: <Typography.Text code copyable className="break-all">{url}</Typography.Text> }))} />
    <Typography.Paragraph>{t.discovery()}</Typography.Paragraph>
  </Card>;
}

/** @aiPurpose Explain authenticated document retrieval without rendering another API explorer. @aiUsage Receive the server-built internal OpenAPI URL. */
export function AdminApiDocumentCard({ url }: { url: string }) {
  const t = useMessages(clientAdminOperationsApiMessages);
  const command = `curl -H "Authorization: Bearer <key>" ${url}`;
  return <Card styles={{ title: { whiteSpace: "normal" } }} title={t.documentTitle()}>
    <div className="flex flex-col gap-3">
      <Typography.Paragraph>{t.documentDescription()}</Typography.Paragraph>
      <div><Typography.Link href={url} target="_blank" rel="noreferrer" className="break-all">{url}</Typography.Link></div>
      <Typography.Paragraph>{t.documentAccess()}</Typography.Paragraph>
      <Typography.Paragraph>{t.documentUsage.rich( { authorization: () => <code>Authorization: Bearer &lt;key&gt;</code> })}</Typography.Paragraph>
      <Typography.Paragraph copyable={{ text: command }}><pre className="whitespace-pre-wrap break-all">{command}</pre></Typography.Paragraph>
      <Alert type="warning" showIcon message={t.keyWarning()} />
    </div>
  </Card>;
}
