"use client";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Card, Collapse, Descriptions, Empty, Space, Table, Typography, type TableProps } from "antd";

import { useFormatter, useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseScenario, DatabaseScenarioResult } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

/** @aiPurpose Render database scenario results within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function DatabaseScenarioResults({ scenario, result, parameters }: DatabaseScenarioResultsProps) {
  const t = useMessages(clientAdminDatabaseMessages);
  const format = useFormatter();
  const columns: TableProps<ResultRow>["columns"] = result.columns.map((column) => ({
    key: column.key,
    width: 220,
    title: <Space direction="vertical"><Typography.Text strong>{column.label}</Typography.Text><Typography.Text type="secondary">{column.description}</Typography.Text></Space>,
    render: (_, row) => {
      const value = row.cells[column.key];
      if (value === null) {
        return <Typography.Text code type="secondary">NULL</Typography.Text>;
      }
      return <span className="whitespace-pre-wrap break-words">{typeof value === "boolean" ? t.format(value ? "trueValue" : "falseValue") : value}</span>;
    },
  }));

  return (
    <section aria-label={t.results()} className="min-w-0">
      <Card title={<Typography.Title level={3}>{t.results()}</Typography.Title>}>
        <Space direction="vertical" size="middle" className="w-full">
          <Typography.Paragraph type="secondary">{scenario.resultDescription}</Typography.Paragraph>
          <Typography.Text role="status">{t.rowCount( { count: result.rows.length })}</Typography.Text>
          <Descriptions column={1} size="small" items={[
            { key: "time", label: t.executedAt(), children: <time dateTime={result.executedAt}>{format.dateTime(new Date(result.executedAt), { dateStyle: "medium", timeStyle: "medium" })}</time> },
            { key: "source", label: t.executionSource(), children: <Typography.Text code className="break-all">{result.source}</Typography.Text> },
          ]} />
          {result.truncated && <Alert type="warning" showIcon message={t.truncated()} description={t.truncatedDescription()} />}
          {result.rows.length === 0 ? (
            <Empty description={<Space direction="vertical"><Typography.Text strong>{t.emptyResults()}</Typography.Text><Typography.Text>{scenario.emptyDescription}</Typography.Text></Space>} />
          ) : (
            <Table<ResultRow>
              aria-label={t.resultTable()}
              rowKey="key"
              size="small"
              columns={columns}
              dataSource={result.rows.map((cells, key) => ({ key, cells }))}
              pagination={false}
              scroll={{ x: "max-content" }}
            />
          )}
          <Collapse items={[
            { key: "parameters", label: t.executedParameters(), children: <pre className="overflow-auto text-xs">{JSON.stringify(parameters, null, 2)}</pre> },
            ...(result.queries && result.queries.length > 0 ? [{
              key: "sql", label: t.executedSql(), children: <Space direction="vertical" size="middle" className="w-full">
                {result.queries.map((query, index) => (
                  <div key={index} className="min-w-0">
                    <pre className="overflow-auto text-xs"><code>{query.sql}</code></pre>
                    <Typography.Text strong>{t.bindings()}</Typography.Text>
                    <pre className="overflow-auto text-xs">{JSON.stringify(query.parameters, null, 2)}</pre>
                  </div>
                ))}
              </Space>,
            }] : []),
          ]} />
        </Space>
      </Card>
    </section>
  );
}

interface DatabaseScenarioResultsProps {
  scenario: DatabaseScenario;
  result: DatabaseScenarioResult;
  parameters: Record<string, string>;
}

interface ResultRow {
  key: number;
  cells: DatabaseScenarioResult["rows"][number];
}
