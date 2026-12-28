/** @aiPurpose Present safe external resource destinations consistently across administration pages. */
"use client";

import { Space, Tag, Typography } from "antd";

import { VisitIcon as ArrowUpRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

import { AdminHelpPopover } from "./admin-help-popover";

/** @aiPurpose Keep resource identity, mode and console actions together with local supporting disclosure. @aiUsage Authorized admin consumers pass safe DTOs; the directory additionally shows purpose. */
export function ExternalResourceLinks({ resources, variant = "compact" }: ExternalResourceLinksProps) {
  const t = useMessages(clientAdminResourcesMessages);
  if (resources.length === 0) {
    return null;
  }
  return (
    <ul className="m-0 list-none space-y-2 p-0" data-external-resource-links>
      {resources.map((resource) => (
        <li key={resource.id} className="min-w-0">
          <Space wrap size="small" align="center" className="max-w-full">
            <Typography.Text strong>{t.format(`kinds.${resource.kind}.name`)}</Typography.Text>
            {resource.target.mode && <Tag>{t.format(`modes.${resource.target.mode}`)}</Tag>}
            <Typography.Text className="break-all">{resource.target.name ?? t.unidentified()}</Typography.Text>
            {resource.stripeIdentity?.conflict && <Tag color="warning">{t.identity.conflict()}</Tag>}
            {resource.actions.map((action) => (
              <Typography.Link key={action.id} href={action.href} target="_blank" rel="noopener noreferrer"
                aria-label={t.openAction({ resource: t.format(`kinds.${resource.kind}.name`), action: t.format(`actions.${action.id}`) })}>
                <Space size="small">{t.format(`actions.${action.id}`)}<ArrowUpRight size="1em" aria-hidden="true" /></Space>
              </Typography.Link>
            ))}
            <ResourceDetails resource={resource} />
          </Space>
          {variant === "detailed" && <Typography.Paragraph type="secondary">{t.format(`kinds.${resource.kind}.purpose`)}</Typography.Paragraph>}
        </li>
      ))}
    </ul>
  );
}

function ResourceDetails({ resource }: { resource: ExternalResource }) {
  const t = useMessages(clientAdminResourcesMessages);
  const missingKeys = [...new Set(resource.actions.flatMap((action) => action.missingKeys))];
  const scopes = [...new Set(resource.actions.map((action) => action.scope))];
  const label = `${t.technicalDetails()}: ${t.format(`kinds.${resource.kind}.name`)}`;
  const identity = resource.stripeIdentity;
  const content = (
    <div className="space-y-2">
      <Typography.Paragraph>{t.format(`kinds.${resource.kind}.purpose`)}</Typography.Paragraph>
      {scopes.map((scope) => <Typography.Paragraph key={scope} type="secondary">{t.format(`scopes.${scope}`)}</Typography.Paragraph>)}
      {identity && <Typography.Paragraph>{t.format(`identity.${identity.source}`)}</Typography.Paragraph>}
      {identity?.conflict && (
        <div role="alert">
          <Typography.Paragraph>{t.identity.conflictDescription()}</Typography.Paragraph>
          {identity.configuredAccountId && <p>{t.identity.configuredAccount()}: <code className="break-all">{identity.configuredAccountId}</code></p>}
          {identity.expectedMode && <p>{t.identity.expectedMode()}: {t.format(`modes.${identity.expectedMode}`)}</p>}
        </div>
      )}
      {resource.target.accountId && resource.target.name !== resource.target.accountId && (
        <Typography.Paragraph>{t.account()}: <code className="break-all">{resource.target.accountId}</code></Typography.Paragraph>
      )}
      {missingKeys.length > 0 && <p>{t.missingKeys()}: <code className="break-all">{missingKeys.join(", ")}</code></p>}
    </div>
  );
  return (
    <AdminHelpPopover title={label}>{content}</AdminHelpPopover>
  );
}

interface ExternalResourceLinksProps {
  resources: readonly ExternalResource[];
  variant?: "compact" | "detailed";
}
