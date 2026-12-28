/** @aiPurpose Present bounded successful authentication facts and metadata-only mail evidence. */
"use client";
import { Alert, Collapse, Descriptions, Empty, Space, Table } from "antd";
import type { TableColumnsType } from "antd";
import { NextIcon as ChevronRight } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { clientAdminUserDetailMessages, clientAdminUsersMessages } from "@xsaas/app/generated/i18n/messages.ts";
import type { AdminAuthenticationEmail, AdminAuthenticationEvent, AdminIdentityDiagnostics } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { cn } from "@xsaas/ui/lib/utils.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Keep evidence sources and their limits beside the account under investigation. @aiUsage A null result means a failed read, never an empty event history. */
export function UserIdentityEvidence({ diagnostics }: { diagnostics: AdminIdentityDiagnostics | null }) {
  const t = useMessages(clientAdminUserDetailMessages);
  const usersT = useMessages(clientAdminUsersMessages);
  const locale = useLocale();
  const events: TableColumnsType<AdminAuthenticationEvent> = [
    { title: usersT.created(), key: "time", render: (_, event) => formatDateTime(event.occurredAt, locale) },
    { title: t.authEventTitle(), key: "event", render: (_, event) => t.authEventName({ name: event.name }) },
    { title: t.authEventMethod(), key: "method", render: (_, event) => t.authMethodName({ method: event.method ?? "unknown" }) },
  ];
  const emails: TableColumnsType<AdminAuthenticationEmail> = [
    { title: usersT.created(), key: "time", render: (_, email) => formatDateTime(email.createdAt, locale) },
    { title: t.authEmailTitle(), key: "type", render: (_, email) => t.authEmailType({ type: email.type?.replaceAll("-", "_") ?? "unknown" }) },
    { title: t.authSubmissionTitle(), key: "submission", render: (_, email) => t.authEmailSubmission({ state: email.submission?.replaceAll("-", "_") ?? "unknown" }) },
    { title: t.authDeliveryTitle(), key: "delivery", render: (_, email) => t.authEmailDelivery({ state: email.delivery ?? "unobserved" }) },
  ];
  const content = diagnostics ? <Space direction="vertical" className="w-full">
    <p>{t.authEvidenceLimits()}</p>
    <Table rowKey="id" size="small" dataSource={diagnostics.events} columns={events} pagination={false} scroll={{ x: "max-content" }}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.authNoEvents()} /> }} />
    {diagnostics.eventsTruncated ? <p>{t.authRecentLimit({ count: String(diagnostics.events.length) })}</p> : null}
    <p>{t.authEmailLimits()}</p>
    <Table rowKey="id" size="small" dataSource={diagnostics.emails} columns={emails} pagination={false} scroll={{ x: "max-content" }}
      locale={{ emptyText: <Empty image={Empty.PRESENTED_IMAGE_SIMPLE} description={t.authNoEmails()} /> }}
      expandable={{ columnTitle: <span className="sr-only">{t.authDiagnosticsTitle()}</span>, expandedRowRender: (email) => <Descriptions size="small" column={1} items={[
        { key: "accepted", label: t.authEmailAcceptedAt(), children: email.acceptedAt ? formatDateTime(email.acceptedAt, locale) : t.authUnknown() },
        ...(email.failureCode ? [{ key: "failure", label: t.authFailureCode(), children: <code>{email.failureCode}</code> }] : []),
      ]} /> }} />
    {diagnostics.emailsTruncated ? <p>{t.authRecentLimit({ count: String(diagnostics.emails.length) })}</p> : null}
    <p>{t.authSnapshotAt({ time: formatDateTime(diagnostics.capturedAt, locale) })}</p>
  </Space> : <Alert showIcon type="error" message={t.authReadFailed()} />;
  return <Collapse expandIcon={({ isActive }) => (
    <ChevronRight aria-hidden="true" focusable="false" className={cn("size-3", isActive && "rotate-90")} />
  )} items={[{ key: "evidence", label: t.authDiagnosticsTitle(), children: content }]} />;
}
