"use client";
import { clientAdminCustomerApiKeysMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Descriptions, Drawer, Empty, Flex, Pagination, Tag, Typography } from "antd";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { CustomerKeyAuditPage, CustomerKeyAuditEvent } from "@xsaas/saas-server/modules/account/administration/index.ts";
import { formatApiKeyHint } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Render customer key audit within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function CustomerKeyAudit({ audit, onClose, onPage }: {
  audit: CustomerKeyAuditPage;
  onClose: () => void;
  onPage: (page: number) => void;
}) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  return <Drawer open title={t.auditTitle()} onClose={onClose} size="large">
    <Flex vertical gap="middle">
      <Typography.Text code copyable>{audit.keyId}</Typography.Text>
      {audit.events.length === 0 ? <Empty description={t.noAudit()} /> : audit.events.map((event) => <CustomerKeyEventDetails key={event.id} event={event} />)}
      <Pagination current={audit.page} pageSize={audit.pageSize} total={audit.totalCount} showSizeChanger={false} onChange={onPage} />
    </Flex>
  </Drawer>;
}

function CustomerKeyEventDetails({ event }: { event: CustomerKeyAuditEvent }) {
  const t = useMessages(clientAdminCustomerApiKeysMessages);
  const locale = useLocale();
  return <Descriptions
        column={1} bordered size="small" title={<Tag>{t.format(`events.${event.event}`)}</Tag>}
        items={[
          { key: "name", label: t.name(), children: event.keyName ?? t.unknown() },
          { key: "hint", label: t.hint(), children: event.keyPrefix && event.last4 ? <Typography.Text code>{formatApiKeyHint({ keyPrefix: event.keyPrefix, last4: event.last4 })}</Typography.Text> : t.unknown() },
          { key: "owner", label: t.owner(), children: event.userId ?? t.unknown() },
          { key: "team", label: t.team(), children: event.teamId ?? t.account() },
          { key: "created", label: t.createdAt(), children: event.keyCreatedAt ? formatDateTime(new Date(event.keyCreatedAt), locale) : t.unknown() },
          { key: "expiry", label: t.expiresAt(), children: event.keyExpiresAt ? formatDateTime(new Date(event.keyExpiresAt), locale) : t.noExpiry() },
          { key: "time", label: t.eventTime(), children: formatDateTime(new Date(event.occurredAt), locale) },
          { key: "actor", label: t.actor(), children: <>{t.format(`actors.${event.actorKind}`)} · {event.actorId ?? t.unknown()}</> },
          { key: "reason", label: t.reason(), children: event.reason ?? t.noReason() },
          { key: "before", label: t.beforeScopes(), children: event.beforeScopes?.join(", ") || t.noScopes() },
          { key: "after", label: t.afterScopes(), children: event.afterScopes?.join(", ") || t.noScopes() },
        ]} />;
}
