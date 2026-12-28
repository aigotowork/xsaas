/** @aiPurpose Keep the loaded result table and focused graph row on one shared selection. */
"use client";
import { clientAdminDatabaseExplorerMessages, clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Empty, Input, Space, Table, Tag, Typography } from "antd";
import { useState } from "react";
import { useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseCell, DatabaseScenario, DatabaseScenarioResult } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

const RESULT_PAGE_SIZE = 10;

/** @aiPurpose Select graph roots from already-returned records. @aiUsage Row indices always refer to the unfiltered server result; filtering and table pagination are local. */
export function ResultRecordsBlock({ result, scenario, selectedRow, onSelectRow, onShowGraph, onModifyParameters, graphAvailable }: ResultRecordsProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);
  const [filter, setFilter] = useState("");
  if (!result) {
    return <Empty description={t.notRun()} />;
  }
  const needle = filter.toLocaleLowerCase();
  const rows = result.rows.map((cells, index) => ({ index, cells })).filter((row) => Object.values(row.cells).some((value) => String(value ?? "").toLocaleLowerCase().includes(needle)));
  const columns = [{ key: "show-graph", title: t.showInGraph(), render: (_value: unknown, row: ResultRow) => <Button size="small" disabled={!graphAvailable} onClick={(event) => {
    event.stopPropagation();
    onShowGraph(row.index);
  }}>{t.showInGraph()}</Button> }, ...result.columns.map((column) => ({ key: column.key, title: column.label, render: (_value: unknown, row: ResultRow) => <span title={column.description}>{formatCell(row.cells[column.key])}</span> }))];
  const currentPage = Math.max(1, Math.floor(rows.findIndex((row) => row.index === selectedRow) / RESULT_PAGE_SIZE) + 1);
  return (
    <section aria-label={t.resultTable()} className="explorer-records">
      <Space wrap>
        <Typography.Text>{scenario.resultDescription}</Typography.Text>
        <Tag>{common.rowCount( { count: result.rows.length })}</Tag>
        <Input.Search aria-label={t.filterLoaded()} placeholder={t.filterLoaded()} value={filter} onChange={(event) => {
          setFilter(event.target.value);
        }} allowClear />
        <Typography.Text type="secondary">{t.localFilterHint()}</Typography.Text>
      </Space>
      {result.rows.length === 0 && <Button onClick={onModifyParameters}>{t.editParameters()}</Button>}
      {result.truncated && <Alert type="warning" showIcon message={common.truncated()} />}
      <Table<ResultRow> size="small" rowKey="index" dataSource={rows} columns={columns} scroll={{ x: true }}
        pagination={{
          pageSize: RESULT_PAGE_SIZE, current: currentPage, showSizeChanger: false, onChange: (page) => {
            const row = rows[(page - 1) * RESULT_PAGE_SIZE];
            if (row) {
              onSelectRow(row.index);
            }
          }
        }}
        rowSelection={{
          columnTitle: <span className="sr-only">{t.details()}</span>,
          getCheckboxProps: (row) => ({ name: "explorer-result-selection", "aria-label": `${t.details()}: ${row.index + 1}` }),
          type: "radio", selectedRowKeys: result.rows.length > 0 ? [selectedRow] : [], onChange: (keys) => {
            if (typeof keys[0] === "number") {
              onSelectRow(keys[0]);
            }
          }
        }}
        rowClassName={(row) => row.index === selectedRow ? "explorer-selected-row" : ""}
        onRow={(row) => ({
          onClick: () => {
            onSelectRow(row.index);
          }
        })}
        locale={{ emptyText: scenario.emptyDescription }} />
    </section>
  );
}

/** @aiPurpose Preserve null and boolean distinctions in graph and result values. @aiUsage Apply domain format metadata separately; this function returns raw scalar display. */
export function formatCell(value: DatabaseCell | undefined): string {
  if (value === undefined) {
    return "—";
  }
  if (value === null) {
    return "NULL";
  }
  return String(value);
}

interface ResultRecordsProps {
  result: DatabaseScenarioResult | null;
  scenario: DatabaseScenario;
  selectedRow: number;
  graphAvailable: boolean;
  onSelectRow: (index: number) => void;
  onShowGraph: (index: number) => void;
  onModifyParameters: () => void;
}
interface ResultRow { index: number; cells: Record<string, DatabaseCell> }
