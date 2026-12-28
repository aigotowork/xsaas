/** @aiPurpose Explain statement-scoped measurements, source fields and execution-plan evidence without inventing per-node costs. */
"use client";
import { clientAdminDatabaseExplorerMessages, clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Descriptions, Empty, Popover, Space, Table, Tag, Typography } from "antd";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseCell, DatabaseQueryGraph, DatabaseCardinality, DatabaseScenarioExecution, DatabaseStatementExecution } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

import type { ExplorerSelection } from "./explorer-state";
import type { ExecutionSummaryProps, EntityInspectorProps } from "./workspace-contract";
import { WarningIcon } from "@xsaas/ui/assets/families/icons/feedback.ts";
import { MoreActionsIcon } from "@xsaas/ui/assets/families/icons/navigation.ts";
import { formatCell } from "./result-records";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { formatDateTime } from "@xsaas/saas-server/runtime/utils/formatting/format-date.ts";

/** @aiPurpose Show observed SQL subtotals and execution scope. @aiUsage Metric selection opens the statement analysis for the same execution. */
export function ExecutionSummaryBlock({ execution, pending, stale, error, onInspect }: ExecutionSummaryProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const run = execution?.run;
  return (
    <section className="explorer-summary" aria-label={t.executionSummary()}>
      <div className="explorer-summary-line" role="status" aria-live="polite">
        <ExecutionRunStatus execution={execution} pending={pending} error={error} />
        {stale && <Tag color="warning" role="note" title={t.previousRunHint()} aria-label={t.previousRun()} icon={<WarningIcon className="explorer-icon" aria-hidden="true" />}><span className="explorer-status-label">{t.previousRun()}</span></Tag>}
        {run && <Typography.Text code className="explorer-run-identity" title={run.id} copyable={{ text: run.id, tooltips: [t.copyRunId(), t.copiedRunId()] }}>{run.id.slice(-8)}</Typography.Text>}
        {execution && <InlineExecutionMetrics execution={execution} />}
        {(execution || error) && <Popover trigger="click" title={t.executionSummary()} rootClassName="explorer-metrics-popover" content={<ExecutionMetricDetails execution={execution} error={error} onInspect={onInspect} />}>
          <Button type="text" size="small" aria-label={t.executionSummary()} icon={<MoreActionsIcon className="explorer-icon" aria-hidden="true" />} />
        </Popover>}
      </div>
    </section>
  );
}

function ExecutionRunStatus({ execution, pending, error }: Pick<ExecutionSummaryProps, "execution" | "pending" | "error">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const run = execution?.run;
  const status = run ? t.format(`runStatus.${run.status}`) : t.notRun();
  const title = error ?? (pending ? t.pendingHint() : status);
  const label = pending ? t.running() : error ? t.queryFailed() : status;
  return <Tag className="explorer-summary-status" color={error || run?.status === "failed" ? "error" : undefined} title={title}>{label}</Tag>;
}

function InlineExecutionMetrics({ execution }: { execution: DatabaseScenarioExecution }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const summary = execution.diagnostics.summary;
  return <>
    <span>{t.compactRowsRead()}: <strong>{summary.rowsRead ?? t.unavailable()}</strong></span>
    <span>{t.sqlTime()}: <strong>{t.durationMs({ value: String(summary.sqlDurationMs ?? t.unavailable()) })}</strong></span>
    <span className="explorer-summary-secondary">{t.scenarioTime()}: <strong>{t.durationMs({ value: String(execution.run.scenarioWallMs ?? t.unavailable()) })}</strong></span>
    {execution.diagnostics.metricsCoverage !== "complete" && <Tag className="explorer-summary-secondary" title={t.observedSubtotal()}>{t.observedSubtotalLabel()}</Tag>}
  </>;
}

function ExecutionMetricDetails({ execution, error, onInspect }: Pick<ExecutionSummaryProps, "execution" | "error" | "onInspect">) {
  const run = execution?.run;
  return <div className="explorer-query-context">
    {error && <Typography.Paragraph type="danger">{error}</Typography.Paragraph>}
    {run && <><Typography.Paragraph code copyable>{run.id}</Typography.Paragraph><Typography.Paragraph>{run.completedAt}</Typography.Paragraph></>}
    {execution && <ExpandedExecutionMetrics execution={execution} onInspect={onInspect} />}
  </div>;
}

function ExpandedExecutionMetrics({ execution, onInspect }: { execution: DatabaseScenarioExecution; onInspect: ExecutionSummaryProps["onInspect"] }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const { summary, metricsCoverage } = execution.diagnostics;
  const secondaryMetrics = [
    { key: "statements", value: summary.observedStatementCount },
    { key: "rowsWritten", value: summary.rowsWritten },
    { key: "sqlRows", value: summary.returnedSqlRows },
  ] as const;
  return <>
    <p>{t.rowsRead()}: {summary.rowsRead ?? t.unavailable()}</p>
    <p>{t.sqlTime()}: {t.durationMs({ value: String(summary.sqlDurationMs ?? t.unavailable()) })}</p>
    <p>{t.scenarioTime()}: {t.durationMs({ value: String(execution.run.scenarioWallMs ?? t.unavailable()) })}</p>
    {secondaryMetrics.map((metric) => <p key={metric.key}>{t.format(metric.key)}: <strong>{metric.value ?? t.unavailable()}</strong></p>)}
    <Tag>{t.format(`coverage.${metricsCoverage}`)}</Tag>
    {metricsCoverage !== "complete" && <Typography.Paragraph>{t.observedSubtotal()}</Typography.Paragraph>}
    <Button onClick={onInspect}>{t.diagnostics()}</Button>
  </>;
}

/** @aiPurpose Connect SQL, binding intervals and plan collection to one selected statement. @aiUsage Render in the results analysis tab; statement selection synchronizes the plan canvas. */
export function QueryDiagnosticsBlock({ execution, selectedStatementId, onSelect, onLocate }: { execution: DatabaseScenarioExecution | null; selectedStatementId: string | null; onSelect: (selection: ExplorerSelection) => void; onLocate: (selection: ExplorerSelection) => void }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  if (!execution) {
    return <Empty description={t.notRun()} />;
  }
  const { diagnostics } = execution;
  const statement = diagnostics.statements.find((item) => item.id === selectedStatementId);
  const columns = [
    {
      title: t.statement(), dataIndex: "id", render: (id: string) => <Button type="link" size="small" onClick={() => {
        onSelect({ kind: "statement", id });
      }} title={id}>{statementLabel(id)}</Button>
    },
    { title: t.purpose(), dataIndex: "purpose", render: (value: DatabaseStatementExecution["purpose"]) => t.format(`purposeValue.${value}`) },
    { title: t.interval(), key: "interval", render: (_value: unknown, item: DatabaseStatementExecution) => `${item.startedOffsetMs.toFixed(2)}–${(item.startedOffsetMs + item.bindingWallMs).toFixed(2)} ms` },
    { title: t.bindingTime(), dataIndex: "bindingWallMs", render: (value: number) => `${value.toFixed(2)} ms` },
    ...(["rowsRead", "rowsWritten", "returnedSqlRows", "sqlDurationMs"] as const).map((key) => ({ title: t.format(key === "returnedSqlRows" ? "sqlRows" : key === "sqlDurationMs" ? "sqlTime" : key), dataIndex: key, render: (value: number | null) => value === null ? t.unavailable() : value })),
  ];
  return (
    <section aria-label={t.diagnostics()} className="explorer-diagnostics">
      <Space wrap>
        <Tag>{t.diagnosticOverhead( { rows: String(diagnostics.summary.diagnosticRowsRead ?? t.unavailable()), ms: diagnostics.summary.diagnosticWallMs.toFixed(2) })}</Tag>
        <Tag>{t.format(`planCoverage.${diagnostics.planCoverage}`)}</Tag>
      </Space>
      <Typography.Paragraph type="secondary">{t.statementScopeHint()}</Typography.Paragraph>
      {diagnostics.reasons.length > 0 && <Alert type="info" message={t.coverageReasons()} description={<ul>{diagnostics.reasons.map((reason) => <li key={reason}><code>{reason}</code></li>)}</ul>} />}
      <Table<DatabaseStatementExecution> size="small" rowKey="id" dataSource={diagnostics.statements} columns={columns} pagination={false} scroll={{ x: true }}
        rowClassName={(item) => item.id === selectedStatementId ? "explorer-selected-row" : ""} onRow={(item) => ({
          onClick: () => {
            onSelect({ kind: "statement", id: item.id });
          }
        })} />
      {statement && <StatementDetails statement={statement} />}
      {diagnostics.plans.filter((plan) => !selectedStatementId || plan.statementId === selectedStatementId).map((plan) => <div key={plan.statementId}>
        <Space wrap><Tag title={plan.statementId}>{statementLabel(plan.statementId)}</Tag><Tag>{t.format(`planState.${plan.state}`)}</Tag><Typography.Text>{plan.collectedAt}</Typography.Text></Space>
        {plan.reason && <Typography.Paragraph code>{plan.reason}</Typography.Paragraph>}
        {plan.nodes.length > 0 && <details><summary>{t.planNodes()}</summary>
          {plan.nodes.map((node) => <Button key={node.id} block type="text" className="explorer-detail-field" onClick={() => {
            onLocate({ kind: "plan-node", id: node.id });
          }}>{t.showInGraph()}: {node.kind.toUpperCase()} <code>{node.indexName ?? node.detail}</code></Button>)}
        </details>}
        <pre className="explorer-code">{plan.raw.map((row) => `${row.id} ← ${row.parent}  ${row.detail}`).join("\n")}</pre>
      </div>)}
    </section>
  );
}

/** @aiPurpose Display the selected schema, record, relationship or plan fact locally. @aiUsage Pass the explorer's discriminated selection; this Block never queries missing values or reattributes statement costs. */
export function EntityInspectorBlock({ canGoBack, onBack, ...props }: EntityInspectorProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <section className="explorer-detail">
    {canGoBack && <Button onClick={onBack}>{t.previousSelection()}</Button>}
    <SelectedDetails {...props} />
  </section>;
}

function SelectedDetails({ selection, ...props }: Omit<EntityInspectorProps, "canGoBack" | "onBack">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  if (!selection) {
    return <Empty description={t.selectDetail()} />;
  }
  switch (selection.kind) {
    case "column": {
      return <ColumnInspector {...props} selection={selection} />;
    }
    case "entity": {
      return <EntityDetails {...props} selection={selection} />;
    }
    case "record": {
      return <RecordInspector {...props} selection={selection} />;
    }
    case "relation": {
      return <RelationInspector {...props} selection={selection} />;
    }
    case "statement": {
      const statement = props.execution?.diagnostics.statements.find((item) => item.id === selection.id);
      return statement ? <StatementDetails statement={statement} /> : <Empty description={t.unavailable()} />;
    }
    case "plan-node": {
      return <PlanInspector {...props} selection={selection} />;
    }
  }
}

function ColumnInspector({ schema, queryGraph, execution, selection, onSelect }: FocusedInspectorProps<"column">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);
  const locale = useLocale();
  const entityId = selection.entityId;
  const { column, record, output } = columnContext({ schema, execution, selection });
  const raw = record?.cells[selection.column];
  const formatId = column?.formatId;
  const formatted = formatColumnValue({ value: raw, formatId, locale });
  const occurrences = queryGraph.occurrences.filter((item) => item.entityId === entityId).map((item) => item.id);
  const statements = execution?.diagnostics.statements.filter((statement) => statement.occurrenceIds.some((id) => occurrences.includes(id))) ?? [];
  return <section className="explorer-detail">
    <Typography.Title level={5}>{column?.label ?? output?.label ?? selection.column}</Typography.Title>
    <Typography.Paragraph>{column?.description ?? output?.description}</Typography.Paragraph>
    <Descriptions column={1} size="small" items={[
      { key: "field", label: t.field(), children: <code>{entityId ? `${entityId}.` : ""}{selection.column}</code> },
      { key: "type", label: common.storage(), children: <>{column?.dataType} {column?.format}</> },
      { key: "constraint", label: common.constraints(), children: <ColumnConstraints column={column} /> },
      { key: "raw", label: t.rawValue(), children: record ? <code>{formatCell(raw)}</code> : t.notSelected() },
      { key: "formatted", label: t.formattedValue(), children: record ? formatted : t.notSelected() },
    ]} />
    {statements.map((statement) => <Button key={statement.id} type="link" size="small" onClick={() => {
      onSelect({ kind: "statement", id: statement.id });
    }}>{t.participatesIn( { id: statement.id })}</Button>)}
    <Typography.Paragraph type="secondary">{t.noFieldCost()}</Typography.Paragraph>
  </section>;
}

function ColumnConstraints({ column }: { column: EntityInspectorProps["schema"]["entities"][number]["columns"][number] | undefined }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);
  if (!column) {
    return t.identityUnknown();
  }
  return <Space wrap>{column.primaryKey && <Tag>{common.primaryKey()}</Tag>}<Tag>{common.format(column.nullable ? "nullable" : "notNullable")}</Tag>{column.references && <Tag>{column.references}</Tag>}</Space>;
}

function columnContext({ schema, execution, selection }: Pick<FocusedInspectorProps<"column">, "schema" | "execution" | "selection">) {
  const entity = schema.entities.find((item) => item.id === selection.entityId);
  const column = entity?.columns.find((item) => item.name === selection.column);
  const record = execution?.graph.nodes.find((node) => node.id === selection.recordId);
  const output = !entity ? execution?.result?.columns.find((item) => item.key === selection.column) : undefined;
  return { column, record, output };
}

function EntityDetails({ schema, queryGraph, selection, onSelect }: FocusedInspectorProps<"entity">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const entity = schema.entities.find((item) => item.id === selection.id);
  if (!entity) {
    return <Empty description={t.unavailable()} />;
  }
  const occurrences = queryGraph.occurrences.filter((item) => item.entityId === entity.id).map((item) => item.id);
  const relevant = (expression: NonNullable<DatabaseQueryGraph["conditions"]>[number]) => expression.sources.some((source) => occurrences.includes(source.occurrenceId));
  const conditions = queryGraph.conditions?.filter(relevant) ?? [];
  const ordering = queryGraph.ordering?.filter(relevant) ?? [];

  return <section className="explorer-detail">
    <Typography.Title level={5}>{entity.label}</Typography.Title><Typography.Text code>{entity.name}</Typography.Text>
    <Typography.Paragraph>{entity.description}</Typography.Paragraph>
    <Typography.Paragraph type="secondary">{entity.lifecycle}</Typography.Paragraph><Typography.Text code>{entity.source}</Typography.Text>
    {entity.keys.map((key) => <Tag key={key.name}>{t.format(`keyKind.${key.kind}`)}: {key.columns.join(", ")}{key.conditional ? ` · ${t.conditional()}` : ""}</Tag>)}
    {conditions.length > 0 && <Descriptions column={1} size="small" items={[{ key: "conditions", label: t.queryConditions(), children: conditions.map((condition) => <Typography.Paragraph key={condition.sql} code>{condition.sql}</Typography.Paragraph>) }]} />}
    {ordering.length > 0 && <Descriptions column={1} size="small" items={[{ key: "ordering", label: t.queryOrdering(), children: ordering.map((order) => <Typography.Paragraph key={order.sql} code>{order.sql}</Typography.Paragraph>) }]} />}
    {entity.columns.map((column) => <Button key={column.name} block type="text" className="explorer-detail-field" onClick={() => {
      onSelect({ kind: "column", entityId: entity.id, column: column.name });
    }}>{column.label}<code>{column.name}</code></Button>)}
  </section>;
}

function RecordInspector({ execution, selection, onSelect }: FocusedInspectorProps<"record">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);

  const record = execution?.graph.nodes.find((item) => item.id === selection.id);
  return record ? <section className="explorer-detail"><Typography.Title level={5}>{record.label}</Typography.Title><Tag>{t.format(`nodeKind.${record.kind}`)}</Tag>
    <Typography.Paragraph code>{record.identity ? JSON.stringify(record.identity) : t.identityUnknown()}</Typography.Paragraph>
    {Object.entries(record.cells).map(([key, value]) => <Button key={key} block type="text" className="explorer-detail-field" onClick={() => {
      onSelect({ kind: "column", entityId: record.entityId ?? "", column: key, recordId: record.id });
    }}>{key}<code>{formatCell(value)}</code></Button>)}
    <Typography.Paragraph>{t.loadedRows( { count: record.resultRowIndices.length })}</Typography.Paragraph>
  </section> : <Empty description={t.unavailable()} />;
}

function RelationInspector({ schema, queryGraph, execution, selection }: FocusedInspectorProps<"relation">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);

  const queryJoin = selection.source === "query" ? queryGraph.joins.find((item) => item.id === selection.id) : undefined;
  const resultEdge = selection.source === "result" ? execution?.graph.edges.find((item) => item.id === selection.id) : undefined;
  const relationId = queryJoin?.schemaRelationId ?? resultEdge?.schemaRelationId ?? selection.id;
  const relation = schema.relations.find((item) => item.id === relationId);
  return <section className="explorer-detail"><Typography.Title level={5}>{relation?.role ?? resultEdge?.role ?? queryJoin?.type ?? t.relationship()}</Typography.Title>
    {relation ? <>
      <Typography.Paragraph code>{relation.fromEntityId} ({relation.fromColumns.join(", ")}) → {relation.toEntityId} ({relation.toColumns.join(", ")})</Typography.Paragraph>
      <Descriptions size="small" column={1} items={[
        { key: "to", label: t.perSource(), children: cardinalityText(relation.toPerFrom) },
        { key: "from", label: t.perTarget(), children: cardinalityText(relation.fromPerTo) },
        { key: "evidence", label: t.evidence(), children: relation.evidence.map((evidence) => t.format(`evidenceValue.${evidence}`)).join(", ") },
      ]} />
    </> : <Typography.Paragraph>{t.logicalRelationship()}</Typography.Paragraph>}
    {queryJoin && <Typography.Paragraph code>{queryJoin.fieldPairs.map((pair) => `${pair.from} → ${pair.to}`).join(", ")}</Typography.Paragraph>}
  </section>;
}

function PlanInspector({ queryGraph, execution, selection, onSelect }: FocusedInspectorProps<"plan-node">) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);

  const plan = execution?.diagnostics.plans.find((item) => item.nodes.some((node) => node.id === selection.id));
  const node = plan?.nodes.find((item) => item.id === selection.id);
  return node ? <section className="explorer-detail"><Typography.Title level={5}>{node.kind.toUpperCase()}</Typography.Title><Typography.Paragraph code>{node.detail}</Typography.Paragraph>
    <Descriptions size="small" column={1} items={[
      { key: "index", label: t.index(), children: node.indexName ?? t.unavailable() },
      { key: "covering", label: t.covering(), children: node.covering === null ? t.unavailable() : common.format(node.covering ? "trueValue" : "falseValue") },
      { key: "mapping", label: t.mapping(), children: t.format(`mappingValue.${node.mapping}`) },
      {
        key: "statement", label: t.statement(), children: <Button type="link" size="small" onClick={() => {
          onSelect({ kind: "statement", id: node.statementId });
        }}>{node.statementId}</Button>
      },
      { key: "time", label: t.collectedAt(), children: plan?.collectedAt },
    ]} />
    <Typography.Paragraph type="secondary">{t.planEvidenceHint()}</Typography.Paragraph>
    {node.mapping === "matched" && node.occurrenceId && <Button size="small" onClick={() => {
      const occurrence = queryGraph.occurrences.find((item) => item.id === node.occurrenceId);
      if (occurrence) {
        onSelect({ kind: "entity", id: occurrence.entityId });
      }
    }}>{t.sourceEntity()}</Button>}
  </section> : <Empty description={t.unavailable()} />;
}

function StatementDetails({ statement }: { statement: DatabaseStatementExecution }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <section className="explorer-detail">
    <Typography.Title level={5} title={statement.id}>{statementLabel(statement.id)}</Typography.Title>
    <Descriptions column={1} size="small" items={[
      { key: "source", label: t.source(), children: <code>{statement.source}</code> },
      { key: "duration", label: t.sqlTimeSource(), children: statement.sqlDurationSource },
      { key: "attempts", label: t.attempts(), children: statement.attempts ?? t.unavailable() },
      { key: "counterScope", label: t.counterScope(), children: t.format(`counterScopeValue.${statement.counterScope}`) },
      { key: "scope", label: t.occurrences(), children: statement.occurrenceIds.join(", ") || t.unavailable() },
    ]} />
    <Typography.Text strong>{t.sql()}</Typography.Text><pre className="explorer-code">{statement.sql}</pre>
    <Typography.Text strong>{t.bindings()}</Typography.Text><pre className="explorer-code">{JSON.stringify(statement.parameters, null, 2)}</pre>
  </section>;
}

/** @aiPurpose Show structural minimum and maximum with explicit unknowns. @aiUsage Use the same range in edge labels and relation details. */
export function cardinalityText(cardinality: DatabaseCardinality): string {
  return `${cardinality.min === "unknown" ? "?" : cardinality.min}..${cardinality.max === "many" ? "N" : cardinality.max === "unknown" ? "?" : cardinality.max}`;
}

function statementLabel(id: string): string {
  const match = /^statement-(\d+)$/.exec(id);
  return match ? `S${match[1]}` : id;
}

function formatColumnValue({ value, formatId, locale }: { value: DatabaseCell | undefined; formatId?: string; locale: Locale }): string {
  if (formatId === "unixMilliseconds" && typeof value === "number") {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) {
      return formatDateTime(date, locale);
    }
  }
  return formatCell(value);
}

interface FocusedInspectorProps<Kind extends ExplorerSelection["kind"]> extends Omit<EntityInspectorProps, "selection" | "canGoBack" | "onBack"> {
  selection: Extract<ExplorerSelection, { kind: Kind }>;
}
