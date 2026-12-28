/** @aiPurpose Present bounded D1 records and independent Cloudflare Queue diagnostics. */
"use client";
import { clientAdminOperationsJobsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Collapse, Descriptions, Table, Tag, Typography } from "antd";
import type { TableColumnsType } from "antd";
import { parseAsInteger, useQueryStates } from "nuqs";
import { ADMIN_TABLE_PAGE_SIZE_OPTIONS, DEFAULT_ADMIN_TABLE_PAGE_SIZE } from "@xsaas/app/config/constants.ts";
import type { QueueMessageTableRow, QueueMetricsTableState, QueuePreviewTableState, ScheduledJobTableRow } from "@xsaas/saas-server/modules/scheduler/index.ts";
import { ClientRelativeTime } from "@xsaas/saas-client/components/client-relative-time.tsx";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";
import { AdminHelpPopover } from "../_components/console/admin-help-popover";

/** @aiPurpose List only the pending D1 rows read for this request. @aiUsage Pass the service’s actual read limit alongside serialized jobs. */
export function D1ScheduledJobsTable({ jobs, limit }: { jobs: ScheduledJobTableRow[]; limit: number }) {
  const t = useMessages(clientAdminOperationsJobsMessages);
  const locale = useLocale();
  const pagination = useSamplePagination({ source: "d1", total: jobs.length });
  const columns: TableColumnsType<ScheduledJobTableRow> = [
    { title: t.type(), dataIndex: "type", render: (value: string, job) => <div><div>{value}</div><Typography.Text code copyable className="break-all">{job.id}</Typography.Text></div> },
    { title: t.dedupeKey(), dataIndex: "dedupeKey", render: (value: string) => <Typography.Text code copyable className="break-all">{value}</Typography.Text> },
    { title: t.runAt(), dataIndex: "runAt", render: (value: string) => <div><ClientRelativeTime value={value} locale={locale} /><div>{formatDateTime(value, locale)}</div></div> },
    { title: t.status(), dataIndex: "runAt", render: (value: string) => {
      const isDue = new Date(value).getTime() <= Date.now();
      return <Tag color={isDue ? "warning" : "default"}>{isDue ? t.due() : t.scheduled()}</Tag>;
    } },
  ];
  return (
    <Card styles={{ title: { whiteSpace: "normal" } }} title={t.d1Title()} extra={<AdminHelpPopover title={t.d1Title()}><Typography.Paragraph>{t.d1Description()}</Typography.Paragraph></AdminHelpPopover>}>
      <Typography.Paragraph type="secondary">{t.d1Scope({ count: jobs.length, limit })}</Typography.Paragraph>
      <Table<ScheduledJobTableRow>
        rowKey="id" columns={columns} dataSource={jobs} pagination={pagination} scroll={{ x: 760 }}
        locale={{ emptyText: t.noPendingJobs() }}
        expandable={{ columnTitle: t.payload(), expandedRowRender: (job) => <PayloadDetails label={t.payload()} value={JSON.stringify(job.payload, null, 2)} /> }}
      />
    </Card>
  );
}

/** @aiPurpose Keep backlog metrics separate from the non-destructive message sample. @aiUsage Pass both source states without turning unavailable data into zero. */
export function CloudflareQueueTable({ queueMetrics, queuePreview, limit }: {
  queueMetrics: QueueMetricsTableState;
  queuePreview: QueuePreviewTableState;
  limit: number;
}) {
  const t = useMessages(clientAdminOperationsJobsMessages);
  const locale = useLocale();
  const messages = queuePreview.status === "ready" ? queuePreview.messages : [];
  const pagination = useSamplePagination({ source: "queue", total: messages.length });
  const columns: TableColumnsType<QueueMessageTableRow> = [
    { title: t.message(), dataIndex: "id", render: (value: string) => <Typography.Text code copyable className="break-all">{value}</Typography.Text> },
    { title: t.published(), dataIndex: "publishedAt", render: (value: string) => formatDateTime(value, locale) },
    { title: t.attempts(), dataIndex: "attempts" },
  ];
  return (
    <Card styles={{ title: { whiteSpace: "normal" } }} title={t.queueTitle()} extra={<AdminHelpPopover title={t.queueTitle()}><Typography.Paragraph>{t.queueDescription({ queueName: queuePreview.queueName })}</Typography.Paragraph></AdminHelpPopover>}>
      <div className="flex flex-col gap-4">
        <QueueMetrics queueMetrics={queueMetrics} />
        {queuePreview.status === "ready" ? <>
          <Typography.Text type="secondary">{t.previewScope({ count: messages.length, limit })}</Typography.Text>
          <Table<QueueMessageTableRow>
            rowKey="id" columns={columns} dataSource={messages} pagination={pagination} scroll={{ x: 640 }}
            locale={{ emptyText: t.noPreviewMessages() }}
            expandable={{ columnTitle: t.payload(), expandedRowRender: (row) => <Collapse items={[
              { key: "payload", label: t.payload(), children: <PayloadDetails label={t.payload()} value={row.bodyText} /> },
              { key: "metadata", label: t.metadata(), children: <PayloadDetails label={t.metadata()} value={JSON.stringify(row.metadata, null, 2)} /> },
            ]} /> }}
          />
        </> : <QueueConfigAlert queuePreview={queuePreview} />}
      </div>
    </Card>
  );
}

function PayloadDetails({ label, value }: { label: string; value: string }) {
  return <Typography.Paragraph aria-label={label} copyable={{ text: value }}><pre className="max-h-80 overflow-auto whitespace-pre-wrap break-all">{value}</pre></Typography.Paragraph>;
}

function QueueConfigAlert({ queuePreview }: { queuePreview: Exclude<QueuePreviewTableState, { status: "ready" }> }) {
  const t = useMessages(clientAdminOperationsJobsMessages);
  if (queuePreview.status === "missing-config") {
    return <Alert type="warning" showIcon message={t.previewNotConfigured()} description={t.configHelp.rich( { names: () => <code>{queuePreview.missing.join(", ")}</code> })} />;
  }
  const message = queuePreview.status === "not-found"
    ? t.queueNotFound( { queueName: queuePreview.queueName })
    : queuePreview.message === "Unable to preview Cloudflare Queue messages." ? t.previewError() : queuePreview.message;
  return <Alert type={queuePreview.status === "error" ? "error" : "warning"} showIcon message={t.previewUnavailable()} description={message} />;
}

function QueueMetrics({ queueMetrics }: { queueMetrics: QueueMetricsTableState }) {
  const t = useMessages(clientAdminOperationsJobsMessages);
  const locale = useLocale();
  if (queueMetrics.status !== "ready") {
    const message = queueMetrics.status === "missing-binding" ? t.missingBinding()
      : queueMetrics.message === "Unable to load scheduler queue metrics." ? t.metricsError() : queueMetrics.message;
    return <Alert type="warning" showIcon message={t.metricsUnavailable()} description={message} />;
  }
  return <Descriptions bordered size="small" column={{ xs: 1, sm: 3 }} items={[
    { key: "count", label: t.backlogMessages(), children: queueMetrics.backlogCount.toLocaleString(locale) },
    { key: "bytes", label: t.backlogSize(), children: formatBytes({ bytes: queueMetrics.backlogBytes, locale }) },
    { key: "oldest", label: t.oldestMessage(), children: queueMetrics.oldestMessageTimestamp ? formatDateTime(queueMetrics.oldestMessageTimestamp, locale) : t.none() },
  ]} />;
}

function useSamplePagination({ source, total }: { source: "d1" | "queue"; total: number }) {
  const [query, setQuery] = useQueryStates({ page: parseAsInteger.withDefault(1), pageSize: parseAsInteger.withDefault(DEFAULT_ADMIN_TABLE_PAGE_SIZE) }, {
    urlKeys: { page: `${source}Page`, pageSize: `${source}PageSize` },
  });
  const pageSize = ADMIN_TABLE_PAGE_SIZE_OPTIONS.includes(query.pageSize) ? query.pageSize : DEFAULT_ADMIN_TABLE_PAGE_SIZE;
  const current = Math.min(Math.max(1, query.page), Math.max(1, Math.ceil(total / pageSize)));
  return {
    current, pageSize, total, showSizeChanger: true, pageSizeOptions: ADMIN_TABLE_PAGE_SIZE_OPTIONS,
    onChange: (page: number, nextPageSize: number) => {
      void setQuery({ page: nextPageSize === pageSize ? page : 1, pageSize: nextPageSize });
    },
  };
}

function formatBytes({ bytes, locale }: { bytes: number; locale: string }): string {
  if (bytes === 0) {
    return "0 B";
  }
  const units = ["B", "KB", "MB", "GB", "TB"];
  const exponent = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const value = bytes / 1024 ** exponent;
  const digits = value >= 10 || exponent === 0 ? 0 : 1;
  return `${value.toLocaleString(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })} ${units[exponent]}`;
}
