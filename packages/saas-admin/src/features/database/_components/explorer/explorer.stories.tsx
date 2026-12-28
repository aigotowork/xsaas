/** @aiPurpose Exercise relationship exploration, statement diagnostics and retained local selections with synthetic data. */
import type { Meta, StoryObj } from "@storybook/nextjs-vite";
import { expect, fn, userEvent, waitFor, within } from "storybook/test";
import { useState } from "react";
import { DEFAULT_LOCALE, isKnownLocale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminDatabaseExplorerMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { databaseExecutionFixture, databaseFetchFixture, databaseQueryFixture, databaseResultFixture, databaseScenarioFixture, databaseSchemaFixture, installDatabaseTransport } from "../database.fixture.ts";
import { withDatabaseConsole } from "../database.preview.tsx";
import { DatabaseExplorer } from "./database-explorer";
import { EntityInspectorBlock, ExecutionSummaryBlock, QueryDiagnosticsBlock } from "./execution-details";
import { createExplorerSession, type ExplorerMode, type ExplorerSelection } from "./explorer-state";
import { GraphScopeBlock } from "./graph-scope";
import { QueryRunnerBlock } from "./query-runner";
import { RelationshipCanvasBlock } from "./relationship-canvas";
import { ResultRecordsBlock } from "./result-records";
import "./styles/explorer.scss";

const cancelWaiting = fn();
const runQuery = fn();
const showGraph = fn();
const modifyParameters = fn();
const selectScenario = fn();
const editDraft = fn();
const inspectExecution = fn();

const meta = {
  title: "Admin/Database/Relationship explorer",
  component: DatabaseExplorer,
  subcomponents: { QueryRunnerBlock, GraphScopeBlock, RelationshipCanvasBlock, ResultRecordsBlock, ExecutionSummaryBlock, QueryDiagnosticsBlock, EntityInspectorBlock },
  args: { scenarios: [databaseScenarioFixture], schemaGraph: databaseSchemaFixture, scenarioGraphs: { [databaseScenarioFixture.id]: databaseQueryFixture } },
  decorators: [withDatabaseConsole],
  parameters: { docs: { description: { component: "The production explorer and its real blocks use a deliberately partial membership projection, shared result-graph selector and synthetic statement/plan measurements. Only explicit Run consumes controlled HTTP. Row filtering, graph scope and selection remain local. These scenes cannot prove D1 timing, SQL execution, authorization or full query provenance." } } },
  beforeEach() {
    for (const callback of [cancelWaiting, runQuery, showGraph, modifyParameters, selectScenario, editDraft, inspectExecution]) {
      callback.mockClear();
    }
    return installDatabaseTransport();
  },
} satisfies Meta<typeof DatabaseExplorer>;

export default meta;
type Story = StoryObj<typeof meta>;

export const RunWorkspace: Story = {
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByRole("button", { name: t.run() }));
    await waitFor(async () => {
      await expect(canvas.getByRole("status")).toHaveTextContent(t.runStatus.completed());
    });
    await expect(databaseFetchFixture).toHaveBeenCalledOnce();
  },
};

export const NoScenarios: Story = { args: { scenarios: [] } };

export const StopWaiting: Story = {
  render: () => <div className="database-explorer"><QueryRunnerBlock scenarios={[databaseScenarioFixture]} scenario={databaseScenarioFixture} draft={databaseExecutionFixture.run.parameters} pending error={null} parametersRequest={null} onScenario={selectScenario} onDraft={editDraft} onRun={runQuery} onCancel={cancelWaiting} /></div>,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("button", { name: t.running() })).toBeDisabled();
    await userEvent.click(canvas.getByRole("button", { name: t.stopWaiting() }));
    await expect(cancelWaiting).toHaveBeenCalledOnce();
    await expect(runQuery).not.toHaveBeenCalled();
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

export const ScopeAndFieldSelection: Story = {
  render: () => <SchemaSelection />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    const toggle = canvas.getByRole("checkbox", { name: t.toggleEntity({ entity: "team" }) });
    await userEvent.click(toggle);
    await expect(toggle).not.toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: t.oneHop() }));
    await expect(toggle).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: "Workspace team" }));
    await userEvent.click(canvas.getByRole("button", { name: "Workspace name name" }));
    await expect(canvas.getByText("team.name", { exact: true })).toBeVisible();
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

export const LoadedRecords: Story = {
  render: () => <RecordSelection />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole("searchbox", { name: t.filterLoaded() }), "membership-inactive");
    await expect(canvas.queryByText("membership-active", { exact: true })).not.toBeInTheDocument();
    const selection = canvas.getByRole("radio", { name: `${t.details()}: 2` });
    await userEvent.click(selection);
    await expect(selection).toBeChecked();
    await userEvent.click(canvas.getByRole("button", { name: t.showInGraph() }));
    await expect(showGraph).toHaveBeenCalledWith(1);
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

export const EmptyRecords: Story = {
  render: () => <div className="database-explorer"><ResultRecordsBlock result={{ ...databaseResultFixture, rows: [] }} scenario={databaseScenarioFixture} selectedRow={0} graphAvailable={false} onSelectRow={showGraph} onShowGraph={showGraph} onModifyParameters={modifyParameters} /></div>,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    await userEvent.click(within(canvasElement).getByRole("button", { name: t.editParameters() }));
    await expect(modifyParameters).toHaveBeenCalledOnce();
  },
};

export const StatementAndPlan: Story = {
  globals: { theme: "dark" },
  render: () => <DiagnosticSelection />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    await userEvent.click(canvas.getByText(t.planNodes(), { exact: true }));
    await userEvent.click(canvas.getByRole("button", { name: `${t.showInGraph()}: SEARCH team_pk` }));
    await expect(canvas.getAllByText("SEARCH team USING INDEX team_pk (id=?)").length).toBeGreaterThan(0);
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

export const PreviousExecution: Story = {
  render: () => <div className="database-explorer"><ExecutionSummaryBlock execution={databaseExecutionFixture} pending={false} stale error={null} onInspect={inspectExecution} /></div>,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    await expect(canvas.getByRole("note", { name: t.previousRun() })).toBeVisible();
    await userEvent.click(canvas.getByRole("button", { name: t.executionSummary() }));
    await userEvent.click(within(canvasElement.ownerDocument.body).getByRole("button", { name: t.diagnostics() }));
    await expect(inspectExecution).toHaveBeenCalledOnce();
  },
};

export const CanvasModes: Story = {
  render: () => <CanvasSelection />,
  async play({ canvasElement, globals }) {
    const t = await getMessages({ locale: isKnownLocale(globals.locale) ? globals.locale : DEFAULT_LOCALE, module: clientAdminDatabaseExplorerMessages });
    const canvas = within(canvasElement);
    const pin = (await canvas.findAllByRole("button", { name: t.pin() }))[0];
    await userEvent.click(pin);
    await expect(await canvas.findByRole("button", { name: t.unpin() })).toHaveAttribute("aria-pressed", "true");
    const queryMode = canvas.getByRole("radio", { name: t.modes.query() });
    queryMode.focus();
    await expect(queryMode).toHaveFocus();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: t.modes.data() })).toBeChecked();
    await userEvent.keyboard("{ArrowRight}");
    await expect(canvas.getByRole("radio", { name: t.modes.plan() })).toBeChecked();
    await expect(databaseFetchFixture).not.toHaveBeenCalled();
  },
};

function SchemaSelection() {
  const [visibleIds, setVisibleIds] = useState(databaseSchemaFixture.entities.map(({ id }) => id));
  const [selection, setSelection] = useState<ExplorerSelection | null>(null);
  return <div className="database-explorer">
    <GraphScopeBlock schema={databaseSchemaFixture} queryGraph={databaseQueryFixture} visibleIds={visibleIds} onChange={setVisibleIds} onSelect={(id) => setSelection({ kind: "entity", id })} />
    <EntityInspectorBlock schema={databaseSchemaFixture} queryGraph={databaseQueryFixture} execution={databaseExecutionFixture} selection={selection} canGoBack={false} onBack={modifyParameters} onSelect={setSelection} />
  </div>;
}

function RecordSelection() {
  const [selectedRow, setSelectedRow] = useState(0);
  return <div className="database-explorer"><ResultRecordsBlock result={databaseResultFixture} scenario={databaseScenarioFixture} selectedRow={selectedRow} graphAvailable onSelectRow={setSelectedRow} onShowGraph={showGraph} onModifyParameters={modifyParameters} /></div>;
}

function DiagnosticSelection() {
  const [selection, setSelection] = useState<ExplorerSelection | null>({ kind: "statement", id: "statement-fixture" });
  return <div className="database-explorer">
    <QueryDiagnosticsBlock execution={databaseExecutionFixture} selectedStatementId="statement-fixture" onSelect={setSelection} onLocate={setSelection} />
    <EntityInspectorBlock schema={databaseSchemaFixture} queryGraph={databaseQueryFixture} execution={databaseExecutionFixture} selection={selection} canGoBack={false} onBack={modifyParameters} onSelect={setSelection} />
  </div>;
}

function CanvasSelection() {
  const [mode, setMode] = useState<ExplorerMode>("query");
  const [session, setSession] = useState(() => ({ ...createExplorerSession({ scenario: databaseScenarioFixture, queryGraph: databaseQueryFixture }), execution: databaseExecutionFixture }));
  return <div className="database-explorer"><RelationshipCanvasBlock mode={mode} schema={databaseSchemaFixture} queryGraph={databaseQueryFixture} session={session} locateRequest={null} onMode={setMode}
    onSelect={(selection) => setSession((current) => ({ ...current, selection }))}
    onPositions={(positions) => setSession((current) => ({ ...current, positions: { ...current.positions, [mode]: positions } }))}
    onTogglePin={(id) => setSession((current) => ({ ...current, pinnedIds: current.pinnedIds.includes(id) ? current.pinnedIds.filter((value) => value !== id) : [...current.pinnedIds, id] }))}
    onToggleCollapse={(id) => setSession((current) => ({ ...current, collapsedIds: current.collapsedIds.includes(id) ? current.collapsedIds.filter((value) => value !== id) : [...current.collapsedIds, id] }))}
    onExpandRecords={() => setSession((current) => ({ ...current, expandedRecords: true }))} onRunWithPlan={runQuery} /></div>;
}
