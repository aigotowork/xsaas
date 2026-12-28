/** @aiPurpose Coordinate the read-only relationship workspace through one execution and shared local selection. */
"use client";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import { clientAdminDatabaseExplorerMessages, clientAdminDatabaseMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Empty, Tabs } from "antd";
import { parseAsStringLiteral, useQueryState } from "nuqs";
import { useEffect, useRef, useState } from "react";
import { useLocale, useMessages } from "@xsaas/i18n/client.ts";
import type { DatabaseScenario } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseQueryGraph, DatabaseScenarioExecution, DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import { browserHttpClient } from "@xsaas/saas-client/runtime/browser-http-client.ts";
import { databaseExplorerRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-explorer.schema.ts";
import { DatabaseExplorerLayout } from "../../_layouts/database-explorer-layout";
import { EntityInspectorBlock, ExecutionSummaryBlock, QueryDiagnosticsBlock } from "./execution-details";
import { createExplorerSession, EXPLORER_MODES, hasChangedParameters, normalizeExplorerParameters, transitionExplorerSession, type ExplorerSelection, type ExplorerSession } from "./explorer-state";
import { GraphScopeBlock } from "./graph-scope";
import { QueryRunnerBlock } from "./query-runner";
import { RelationshipCanvasBlock } from "./relationship-canvas";
import type { ExplorerPanel, ExplorerSignal, ExplorerResultView } from "./workspace-contract";

import { ResultRecordsBlock } from "./result-records";
import "./styles/explorer.scss";

const EMPTY_QUERY_GRAPH: DatabaseQueryGraph = { rootOccurrenceId: null, occurrences: [], joins: [], outputs: [], coverage: "partial" };

/** @aiPurpose Initialize the explorer from server-provided catalogues without reading business records. @aiUsage Mount inside the existing admin provider and nuqs adapter; query parameters and executions remain in memory. */
export function DatabaseExplorer(props: DatabaseExplorerProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return props.scenarios.length > 0 ? <ExplorerWorkspace {...props} /> : <Empty description={t.noScenarios()} />;
}

function ExplorerWorkspace({ scenarios, schemaGraph, scenarioGraphs }: DatabaseExplorerProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const common = useMessages(clientAdminDatabaseMessages);
  const locale = useLocale();
  const [scenarioId, setScenarioId] = useQueryState("explorerScenario", { defaultValue: findExplorerScenario({ scenarios, id: "team-members" }).id });
  const [mode, setMode] = useQueryState("explorerMode", parseAsStringLiteral(EXPLORER_MODES).withDefault("query"));
  const [resultView, setResultView] = useState<ExplorerResultView>("records");
  const [panelRequest, setPanelRequest] = useState<ExplorerSignal<ExplorerPanel | null> | null>(null);
  const [selectionSignal, setSelectionSignal] = useState<ExplorerSignal<null> | null>(null);
  const [parametersRequest, setParametersRequest] = useState<ExplorerSignal<null> | null>(null);
  const [locateRequest, setLocateRequest] = useState<ExplorerSignal<ExplorerSelection> | null>(null);
  const [previousSelection, setPreviousSelection] = useState<ExplorerSelection | null>(null);
  const [sessions, setSessions] = useState<Record<string, ExplorerSession>>(() => Object.fromEntries(scenarios.map((scenario) => [scenario.id, createExplorerSession({ scenario, queryGraph: scenarioGraphs[scenario.id] ?? EMPTY_QUERY_GRAPH })])));
  const controllers = useRef(new Map<string, AbortController>());
  const scenario = findExplorerScenario({ scenarios, id: scenarioId });
  const session = sessions[scenario.id];
  const { execution, queryGraph, pending, stale } = explorerExecutionState({ scenario, session, initialQueryGraph: scenarioGraphs[scenario.id] });

  useEffect(() => {
    const activeControllers = controllers.current;
    return () => {
      for (const controller of activeControllers.values()) {
        controller.abort();
      }
    };
  }, []);

  useEffect(() => {
    setPreviousSelection(null);
  }, [scenario.id, execution?.run.id]);

  function patchSession({ id = scenario.id, update }: { id?: string; update: (current: ExplorerSession) => ExplorerSession }) {
    setSessions((current) => ({ ...current, [id]: update(current[id]) }));
  }

  function select(selection: ExplorerSelection) {
    const repeated = JSON.stringify(session.selection) === JSON.stringify(selection);
    if (!repeated) {
      setPreviousSelection(session.selection);
    }
    if (repeated) {
      setPanelRequest((current) => ({ count: (current?.count ?? 0) + 1, value: "detail" }));
    } else {
      setSelectionSignal((current) => ({ count: (current?.count ?? 0) + 1, value: null }));
    }
    patchSession({
      update: (current) => {
        let selectedRow = current.selectedRow;
        let selectedStatementId = current.selectedStatementId;
        if (selection.kind === "record" || (selection.kind === "column" && selection.recordId)) {
          const recordId = selection.kind === "record" ? selection.id : selection.recordId;
          const record = current.execution?.graph.nodes.find((node) => node.id === recordId);
          if (record && !record.resultRowIndices.includes(selectedRow)) {
            selectedRow = record.resultRowIndices[0] ?? selectedRow;
          }
        }
        if (selection.kind === "statement") {
          selectedStatementId = selection.id;
        }
        if (selection.kind === "plan-node") {
          selectedStatementId = current.execution?.diagnostics.plans.find((plan) => plan.nodes.some((node) => node.id === selection.id))?.statementId ?? selectedStatementId;
        }
        return { ...current, selection, selectedRow, selectedStatementId };
      }
    });
  }

  function selectRow(selectedRow: number) {
    const record = execution?.graph.nodes.find((node) => node.resultRowIndices.includes(selectedRow));
    if (record) {
      select({ kind: "record", id: record.id });
    }
    // A shared root can belong to many rows; retain the exact row chosen in the table.
    patchSession({ update: (current) => ({ ...current, selectedRow, expandedRecords: false, selection: record ? { kind: "record", id: record.id } : null }) });
    return record;
  }

  function locate(selection: ExplorerSelection) {
    select(selection);
    void setMode(selection.kind === "plan-node" || selection.kind === "statement" ? "plan" : "data");
    setLocateRequest((current) => ({ count: (current?.count ?? 0) + 1, value: selection }));
    setPanelRequest((current) => ({ count: (current?.count ?? 0) + 1, value: null }));
  }

  async function run(diagnostics: "metrics" | "metrics-and-plan") {
    const parameters = normalizeExplorerParameters({ scenario, draft: session.draft });
    const requestId = createRandomId();
    const input = databaseExplorerRequestSchema.safeParse({ id: scenario.id, parameters, requestId, diagnostics });
    if (!parameters || !input.success) {
      patchSession({ update: (current) => ({ ...current, error: common.invalidParameters() }) });
      return;
    }
    setPreviousSelection(null);
    const currentScenarioId = scenario.id;
    controllers.current.get(currentScenarioId)?.abort();
    const controller = new AbortController();
    controllers.current.set(currentScenarioId, controller);
    patchSession({ id: currentScenarioId, update: (current) => transitionExplorerSession({ session: current, event: { type: "start", requestId, parameters } }) });
    try {
      const execution = await browserHttpClient.runDatabaseScenarioExecution({ ...input.data, locale }, { signal: controller.signal });
      patchSession({ id: currentScenarioId, update: (current) => transitionExplorerSession({ session: current, event: { type: "complete", requestId, execution, mismatchError: t.queryFailed() } }) });
    } catch (cause) {
      if (!controller.signal.aborted) {
        console.error("Database explorer request failed", cause);
        patchSession({ id: currentScenarioId, update: (current) => transitionExplorerSession({ session: current, event: { type: "failure", requestId, error: t.queryFailed() } }) });
      }
    } finally {
      if (controllers.current.get(currentScenarioId) === controller) {
        controllers.current.delete(currentScenarioId);
      }
    }
  }

  const selectedLabel = selectionLabel({ selection: session.selection, schema: schemaGraph, execution });

  return <DatabaseExplorerLayout panelRequest={panelRequest} selectionSignal={selectionSignal} selectionLabel={selectedLabel} resultsAvailable={execution !== null}
    runBar={
      <QueryRunnerBlock key={scenario.id} scenarios={scenarios} scenario={scenario} draft={session.draft} pending={pending} error={session.error} parametersRequest={parametersRequest}
        onScenario={(id) => {
          setPreviousSelection(null);
          void setScenarioId(id);
        }}
        onDraft={(values) => {
          patchSession({ update: (current) => transitionExplorerSession({ session: current, event: { type: "draft", values } }) });
        }}
        onRun={(diagnostics) => {
          void run(diagnostics);
        }} onCancel={() => {
          controllers.current.get(scenario.id)?.abort();
          if (session.pendingRequestId) {
            patchSession({ update: (current) => transitionExplorerSession({ session: current, event: { type: "failure", requestId: session.pendingRequestId!, error: t.waitingStopped() } }) });
          }
        }} />}
    statusStrip={<ExecutionSummaryBlock execution={execution} pending={pending} stale={stale} error={session.error} onInspect={() => {
      setResultView("diagnostics");
      setPanelRequest((current) => ({ count: (current?.count ?? 0) + 1, value: "results" }));
    }} />}
    scope={<GraphScopeBlock schema={schemaGraph} queryGraph={queryGraph} visibleIds={session.visibleEntityIds}
      onChange={(visibleEntityIds) => {
        patchSession({ update: (current) => ({ ...current, visibleEntityIds }) });
        void setMode("structure");
      }} onSelect={(id) => {
        select({ kind: "entity", id });
      }} />}
    canvas={<RelationshipCanvasBlock mode={mode} schema={schemaGraph} queryGraph={queryGraph} session={session} locateRequest={locateRequest}
      onMode={(value) => {
        void setMode(value);
      }} onSelect={select}
      onPositions={(positions) => {
        patchSession({ update: (current) => ({ ...current, positions: { ...current.positions, [mode]: positions } }) });
      }}
      onTogglePin={(id) => {
        patchSession({ update: (current) => ({ ...current, pinnedIds: toggleId({ ids: current.pinnedIds, id }) }) });
      }}
      onToggleCollapse={(id) => {
        patchSession({ update: (current) => ({ ...current, collapsedIds: toggleId({ ids: current.collapsedIds, id }) }) });
      }}
      onExpandRecords={() => {
        patchSession({ update: (current) => ({ ...current, expandedRecords: true }) });
      }} onRunWithPlan={() => {
        void run("metrics-and-plan");
      }} />}
    detail={<EntityInspectorBlock schema={schemaGraph} queryGraph={queryGraph} execution={execution} selection={session.selection} onSelect={select}
      canGoBack={previousSelection !== null} onBack={() => {
        if (previousSelection) {
          const current = session.selection;
          select(previousSelection);
          setPreviousSelection(current);
        }
      }} />}
    results={<ExplorerResults scenario={scenario} session={session} resultView={resultView} onResultView={setResultView}
      onShowGraph={(selectedRow) => {
        const record = selectRow(selectedRow);
        if (record) {
          locate({ kind: "record", id: record.id });
        }
      }} onModifyParameters={() => {
        setPanelRequest((current) => ({ count: (current?.count ?? 0) + 1, value: null }));
        setParametersRequest((current) => ({ count: (current?.count ?? 0) + 1, value: null }));
      }} onSelectRow={selectRow} onSelect={select} onLocate={locate} />} />;
}

function ExplorerResults({ scenario, session, resultView, onResultView, onShowGraph, onModifyParameters, onSelectRow, onSelect, onLocate }: ExplorerResultsProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const execution = session.execution;
  return <Tabs size="small" activeKey={resultView} onChange={(value) => {
    if (value === "records" || value === "diagnostics") {
      onResultView(value);
    }
  }} destroyOnHidden={false} items={[
    {
      key: "records", label: t.results(), children: <>
        {session.lastSuccessfulExecution && execution?.run.status === "failed" && <Alert type="warning" message={t.previousSuccessfulRun( { id: session.lastSuccessfulExecution.run.id })} />}
        <ResultRecordsBlock key={scenario.id} result={execution?.result ?? (execution?.run.status === "failed" ? session.lastSuccessfulExecution?.result ?? null : null)} scenario={scenario} selectedRow={session.selectedRow} graphAvailable={execution?.run.status === "completed" && execution.graph.nodes.length > 0}
          onShowGraph={onShowGraph} onModifyParameters={onModifyParameters} onSelectRow={onSelectRow} />
      </>
    },
    { key: "diagnostics", label: t.diagnostics(), children: <QueryDiagnosticsBlock execution={execution} selectedStatementId={session.selectedStatementId} onSelect={onSelect} onLocate={onLocate} /> },
  ]} />;
}

function explorerExecutionState({ scenario, session, initialQueryGraph }: {
  scenario: DatabaseScenario; session: ExplorerSession; initialQueryGraph: DatabaseQueryGraph | undefined;
}) {
  const execution = session.execution;
  const queryGraph = execution?.queryGraph ?? initialQueryGraph ?? EMPTY_QUERY_GRAPH;
  const pending = session.pendingRequestId !== null;
  const normalizedDraft = normalizeExplorerParameters({ scenario, draft: session.draft });
  const stale = execution !== null && (pending || session.error !== null || hasChangedParameters({ draft: normalizedDraft ?? session.draft, parameters: execution.run.parameters }));
  return { execution, queryGraph, pending, stale };
}

function findExplorerScenario({ scenarios, id }: { scenarios: DatabaseScenario[]; id: string }) {
  return scenarios.find((scenario) => scenario.id === id) ?? scenarios[0];
}

function selectionLabel({ selection, schema, execution }: { selection: ExplorerSelection | null; schema: DatabaseSchemaGraph; execution: DatabaseScenarioExecution | null }): string | null {
  if (!selection) {
    return null;
  }
  if (selection.kind === "record") {
    return execution?.graph.nodes.find((node) => node.id === selection.id)?.label ?? null;
  }
  if (selection.kind === "entity") {
    return schema.entities.find((entity) => entity.id === selection.id)?.label ?? null;
  }
  if (selection.kind === "column") {
    return selection.column;
  }
  return selection.id;
}

function toggleId({ ids, id }: { ids: string[]; id: string }): string[] {
  return ids.includes(id) ? ids.filter((item) => item !== id) : [...ids, id];
}

interface DatabaseExplorerProps {
  scenarios: DatabaseScenario[];
  schemaGraph: DatabaseSchemaGraph;
  scenarioGraphs: Record<string, DatabaseQueryGraph>;
}

interface ExplorerResultsProps {
  scenario: DatabaseScenario;
  session: ExplorerSession;
  resultView: ExplorerResultView;
  onResultView: (view: ExplorerResultView) => void;
  onShowGraph: (row: number) => void;
  onModifyParameters: () => void;
  onSelectRow: (row: number) => void;
  onSelect: (selection: ExplorerSelection) => void;
  onLocate: (selection: ExplorerSelection) => void;
}
