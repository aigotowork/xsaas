/** @aiPurpose Render actual paged exception roots, process events and staff review receipts. */
"use client";
import { clientAdminBillingWorkbenchConsoleMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { ProDescriptions, ProTable, type ProColumns } from "@ant-design/pro-components";
import { Alert, Collapse, Empty, Space, Tag } from "antd";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import type { BillingException } from "@xsaas/saas-server/modules/billing/queries/exceptions/contracts.ts";
import type { BillingReviewObject, BillingReviewRecord } from "@xsaas/saas-server/modules/billing/queries/reviews/contracts.ts";
import type { queryBillingAudit } from "@xsaas/saas-server/modules/billing/queries/audit.ts";
import { commerceDate } from "@xsaas/saas-server/modules/administration/billing/console/commerce-presentation.ts";
import { workbenchReviewHref } from "@xsaas/saas-server/modules/administration/billing/console/workbench-query.ts";

/** @aiPurpose Show one row per exception root with its next safe investigation step. @aiUsage Workbench RSC initial data. */
export function ExceptionTable({
  items,
  returnTo,
  observedAt,
}: {
  items: BillingException[];
  returnTo: string;
  observedAt: number;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const columns: ProColumns<BillingException>[] = [
    {
      title: t.object(),
      key: "object",
      width: "var(--billing-exception-object-width)",
      render: (_, row) => (
        <div className="billing-exception-summary">
          <Tag>{t.format(row.subject.kind)}</Tag>
          <Link href={workbenchReviewHref({ ...row.subject, returnTo })}>
            {row.subject.id}
          </Link>
        </div>
      ),
    },
    {
      title: t.scope(),
      key: "scope",
      width: "var(--billing-exception-scope-width)",
      render: (_, row) => (
        <div className="billing-exception-summary">
          <span>{row.target.workspaceId}</span>
          {row.target.resource && (
            <span>
              {row.target.resource.kind}: {row.target.resource.id}
            </span>
          )}
        </div>
      ),
    },
    {
      title: t.status(),
      dataIndex: "status",
      width: "var(--billing-exception-status-width)",
      render: (_, row) => (
        <div className="billing-exception-summary">
          <Tag>{row.status}</Tag>
          {row.code}
        </div>
      ),
    },
    {
      title: t.age(),
      key: "age",
      width: "var(--billing-exception-age-width)",
      render: (_, row) =>
        Math.max(0, Math.floor((observedAt - row.updatedAt) / 60_000)),
    },
    {
      title: t.dueAt(),
      dataIndex: "dueAt",
      width: "var(--billing-exception-clock-width)",
      render: (_, row) => <span title={commerceDate(row.dueAt)}>{commerceDate(row.dueAt).slice(0, 19).replace("T", " ")}</span>,
    },
    {
      title: t.nextAttemptAt(),
      dataIndex: "nextAttemptAt",
      width: "var(--billing-exception-clock-width)",
      render: (_, row) => <span title={commerceDate(row.nextAttemptAt)}>{commerceDate(row.nextAttemptAt).slice(0, 19).replace("T", " ")}</span>,
    },
    {
      title: t.open(),
      valueType: "option",
      width: "var(--billing-exception-action-width)",
      render: (_, row) => (
        <Link href={workbenchReviewHref({ ...row.subject, returnTo })}>
          {t.open()}
        </Link>
      ),
    },
  ];
  return (
    <ProTable<BillingException>
      rowKey={(row) => row.subject.id}
      className="billing-exception-table"
      tableLayout="fixed"
      columns={columns}
      dataSource={items}
      search={false}
      options={false}
      size="small"
      pagination={false}
      scroll={{ x: 1100 }}
      locale={{ emptyText: <Empty description={t.empty()} /> }}
    />
  );
}

/** @aiPurpose Preserve event grain, sequence and both clocks. @aiUsage Event audit data, never a business-operation count. */
export function AuditTable({
  items,
  returnTo,
}: {
  items: AuditRecord[];
  returnTo: string;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const columns: ProColumns<AuditRecord>[] = [
    { title: t.sequence(), dataIndex: "sequence", width: 100 },
    { title: t.eventId(), dataIndex: "eventId" },
    { title: t.action(), dataIndex: "type" },
    {
      title: t.actorId(),
      dataIndex: "actorId",
      render: (_, row) => (
        <Space direction="vertical">
          <Tag>{row.actorKind}</Tag>
          {row.actorId}
        </Space>
      ),
    },
    {
      title: t.object(),
      key: "object",
      render: (_, row) => {
        const subject = row.operationId
          ? { kind: "operation", id: row.operationId }
          : row.fulfillmentId
            ? { kind: "fulfillment", id: row.fulfillmentId }
            : null;
        if (subject) {
          return (
            <Link href={workbenchReviewHref({ ...subject, returnTo })}>
              {subject.id}
            </Link>
          );
        }
        const scopeQuery = new URLSearchParams({
          view: "grants",
          ...(row.target.resource
            ? {
                resourceKind: row.target.resource.kind,
                resourceId: row.target.resource.id,
              }
            : {}),
        });
        return row.grantId ? (
          <Link
            href={`/admin/billing/workspaces/${encodeURIComponent(row.target.workspaceId)}?${scopeQuery}`}
          >
            {row.grantId}
          </Link>
        ) : row.sourceId && row.change.kind === "payment" ? (
          <Link
            href={`/admin/billing/purchases/${encodeURIComponent(row.sourceId)}?${new URLSearchParams({ returnTo })}`}
          >
            {row.sourceId}
          </Link>
        ) : (
          (row.sourceId ?? t.unknown())
        );
      },
    },
    {
      title: t.sourceId(),
      key: "source",
      render: (_, row) => (
        <Space direction="vertical">
          <span>{row.sourceId ?? t.never()}</span>
          <span>{row.correlationId}</span>
        </Space>
      ),
    },
    { title: t.reason(), dataIndex: "reason" },
    {
      title: t.recordedAt(),
      dataIndex: "createdAt",
      render: (_, row) => commerceDate(row.createdAt),
    },
    {
      title: t.occurredAt(),
      dataIndex: "occurredAt",
      render: (_, row) => commerceDate(row.occurredAt),
    },
    {
      title: t.outcome(),
      key: "outcome",
      render: (_, row) => (
        <Collapse
          size="small"
          items={[
            {
              key: row.eventId,
              label: row.change.kind,
              children: (
                <pre className="overflow-auto text-xs">
                  {JSON.stringify(row.change, null, 2)}
                </pre>
              ),
            },
          ]}
        />
      ),
    },
  ];
  return (
    <ProTable<AuditRecord>
      rowKey="eventId"
      columns={columns}
      dataSource={items}
      search={false}
      options={false}
      size="small"
      pagination={false}
      scroll={{ x: 1200 }}
      locale={{ emptyText: <Empty description={t.empty()} /> }}
    />
  );
}

/** @aiPurpose Show append-only decisions and their durable related-action identity. @aiUsage Original-object review history and global review audit. */
export function ReviewTable({
  items,
  returnTo,
}: {
  items: BillingReviewRecord[];
  returnTo: string;
}) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  const columns: ProColumns<BillingReviewRecord>[] = [
    {
      title: t.object(),
      key: "object",
      render: (_, row) => (
        <Link href={workbenchReviewHref({ ...row.subject, returnTo })}>
          {t.format(row.subject.kind)}: {row.subject.id}
        </Link>
      ),
    },
    {
      title: t.decision(),
      dataIndex: "decision",
      render: (_, row) => <Tag>{t.format(row.decision)}</Tag>,
    },
    { title: t.reason(), dataIndex: "reason" },
    { title: t.result(), dataIndex: "result" },
    { title: t.actorId(), dataIndex: "actorId" },
    {
      title: t.recordedAt(),
      dataIndex: "createdAt",
      render: (_, row) => commerceDate(row.createdAt),
    },
    {
      title: t.linkedActionId(),
      key: "linkedAction",
      render: (_, row) =>
        row.linkedAction ? (
          <Space direction="vertical">
            <span>{t.format(row.linkedAction.kind)}</span>
            <span>{row.linkedAction.id}</span>
          </Space>
        ) : (
          t.never()
        ),
    },
    { title: t.reviewReceipt(), dataIndex: "id" },
  ];
  return (
    <ProTable<BillingReviewRecord>
      rowKey="id"
      columns={columns}
      dataSource={items}
      search={false}
      options={false}
      size="small"
      pagination={false}
      scroll={{ x: 1200 }}
      locale={{ emptyText: <Empty description={t.empty()} /> }}
    />
  );
}

/** @aiPurpose Distinguish an unavailable read from a successful empty query. @aiUsage Server route read or input failures. */
export function WorkbenchReadError() {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  return <Alert type="error" showIcon message={t.loadFailure()} />;
}

/** @aiPurpose Present exact original facts without deriving a second settlement or fulfillment state. @aiUsage Review detail context. */
export function ReviewObjectPanel({ object }: { object: BillingReviewObject }) {
  const t = useMessages(clientAdminBillingWorkbenchConsoleMessages);
  return (
    <Space direction="vertical" size="large" className="w-full">
      <Alert
        type="info"
        showIcon
        message={t.format(
          object.subject.kind === "operation"
            ? "settlementHelp"
            : object.subject.kind === "payment"
              ? "paymentHelp"
              : "retryHelp",
        )}
      />
      <ProDescriptions<BillingReviewObject>
        title={t.details()}
        column={{ xs: 1, md: 2 }}
        dataSource={object}
      >
        <ProDescriptions.Item label={t.subjectId()}>
          {object.subject.id}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.status()}>
          <Tag>{object.status}</Tag>
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.workspaceId()}>
          {object.target.workspaceId}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.resourceId()}>
          {object.target.resource
            ? `${object.target.resource.kind}: ${object.target.resource.id}`
            : t.never()}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.sourceId()}>
          {object.sourceId ?? t.unknown()}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.code()}>
          {object.code ?? t.never()}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.recordedAt()}>
          {commerceDate(object.createdAt)}
        </ProDescriptions.Item>
        <ProDescriptions.Item label={t.updatedAt()}>
          {commerceDate(object.updatedAt)}
        </ProDescriptions.Item>
        {object.subject.kind === "fulfillment" && (
          <>
            <ProDescriptions.Item label={t.dueAt()}>
              {commerceDate(object.dueAt)}
            </ProDescriptions.Item>
            <ProDescriptions.Item label={t.nextAttemptAt()}>
              {commerceDate(object.nextAttemptAt)}
            </ProDescriptions.Item>
          </>
        )}
        {object.subject.kind === "payment" && (
          <>
            <ProDescriptions.Item label={t.occurredAt()}>
              {commerceDate(object.occurredAt)}
            </ProDescriptions.Item>
            <ProDescriptions.Item label={t.processedAt()}>
              {object.processedAt === null
                ? t.never()
                : commerceDate(object.processedAt)}
            </ProDescriptions.Item>
            <ProDescriptions.Item label={t.nextAttemptAt()}>
              {commerceDate(object.nextAttemptAt)}
            </ProDescriptions.Item>
            <ProDescriptions.Item label={t.requiresReview()}>
              {object.requiresReview ? t.yes() : t.no()}
            </ProDescriptions.Item>
            <ProDescriptions.Item label={t.providerObjectId()}>
              {object.providerObjectId ?? t.unknown()}
            </ProDescriptions.Item>
          </>
        )}
        {object.subject.kind === "operation" && (
          <ProDescriptions.Item label={t.evidence()}>
            {object.evidence ?? t.unknown()}
          </ProDescriptions.Item>
        )}
      </ProDescriptions>
    </Space>
  );
}

type AuditRecord = Awaited<
  ReturnType<typeof queryBillingAudit>
>["items"][number];
