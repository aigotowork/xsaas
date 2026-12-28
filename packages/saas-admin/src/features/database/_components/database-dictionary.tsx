"use client";
import { clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Collapse, Descriptions, Empty, Input, Space, Table, Tag, Typography, type TableProps } from "antd";
import { useQueryState } from "nuqs";

import { useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseTableDescription } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

/** @aiPurpose Render database dictionary within its owning administration task. @aiUsage Use inside the owning management screen under AdminConsoleProvider and locale messages. */
export function DatabaseDictionary({ tables }: DatabaseDictionaryProps) {
  const t = useMessages(clientAdminDatabaseMessages);
  const [search, setSearch] = useQueryState("databaseSearch", { defaultValue: "" });
  const term = search.trim().toLocaleLowerCase();
  const matches = tables.filter((table) => [
    table.name, table.label, table.description,
    ...table.columns.flatMap((column) => [column.name, column.label, column.description]),
  ].some((value) => value.toLocaleLowerCase().includes(term)));

  return (
    <section aria-labelledby="database-dictionary-title">
      <Space direction="vertical" size="middle" className="w-full">
        <div>
          <Typography.Title level={2} id="database-dictionary-title">{t.dictionary()}</Typography.Title>
          <Typography.Paragraph type="secondary">{t.dictionaryDescription()}</Typography.Paragraph>
        </div>
        <Space direction="vertical" className="w-full max-w-xl">
          <label htmlFor="database-dictionary-search">{t.search()}</label>
          <Input id="database-dictionary-search" type="search" allowClear value={search} onChange={(event) => {
            void setSearch(event.target.value);
          }} />
        </Space>
        <Typography.Paragraph role="status" type="secondary">{t.tableCount( { count: matches.length, total: tables.length })}</Typography.Paragraph>
        {matches.length === 0 ? (
          <Empty description={<Space direction="vertical"><Typography.Text strong>{t.noTables()}</Typography.Text><Typography.Text>{t.noTablesDescription()}</Typography.Text></Space>} />
        ) : (
          <Collapse items={matches.map((table) => ({
            key: table.name,
            label: <Space direction="vertical">
              <Space wrap><Typography.Text code>{table.name}</Typography.Text><Typography.Text strong>{table.label}</Typography.Text></Space>
              <Typography.Text type="secondary">{table.description}</Typography.Text>
            </Space>,
            children: <DatabaseTableDetails table={table} />,
          }))} />
        )}
      </Space>
    </section>
  );
}

function DatabaseTableDetails({ table }: { table: DatabaseTableDescription }) {
  const t = useMessages(clientAdminDatabaseMessages);
  const columns: TableProps<DatabaseTableDescription["columns"][number]>["columns"] = [
    {
      title: t.column(), key: "name", width: 180,
      render: (_, column) => <Space direction="vertical">
        <Typography.Text code>{column.name}</Typography.Text>
        {column.label !== column.name && <Typography.Text type="secondary">{column.label}</Typography.Text>}
      </Space>,
    },
    { title: t.meaning(), dataIndex: "description", width: 300 },
    {
      title: t.storage(), key: "storage", width: 220,
      render: (_, column) => <Space direction="vertical"><Typography.Text code>{column.dataType}</Typography.Text>{column.format && <Typography.Text type="secondary">{column.format}</Typography.Text>}</Space>,
    },
    {
      title: t.constraints(), key: "constraints", width: 240,
      render: (_, column) => <Space direction="vertical">
        <Space wrap><Tag>{column.nullable ? t.nullable() : t.notNullable()}</Tag>{column.primaryKey && <Tag>{t.primaryKey()}</Tag>}</Space>
        {column.references && <Typography.Text>{t.references()}: <Typography.Text code className="break-all">{column.references}</Typography.Text></Typography.Text>}
      </Space>,
    },
  ];

  return (
    <Space direction="vertical" size="middle" className="w-full">
      <Descriptions column={1} size="small" items={[
        { key: "lifecycle", label: t.lifecycle(), children: table.lifecycle },
        { key: "source", label: t.source(), children: <Typography.Text code className="break-all">{table.source}</Typography.Text> },
      ]} />
      <Table<DatabaseTableDescription["columns"][number]>
        aria-label={t.columnsFor( { table: table.name })}
        rowKey="name"
        size="small"
        columns={columns}
        dataSource={table.columns}
        pagination={false}
        scroll={{ x: 940 }}
      />
    </Space>
  );
}

interface DatabaseDictionaryProps {
  tables: DatabaseTableDescription[];
}
