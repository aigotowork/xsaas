/** @aiPurpose Define the workspace regions, disclosure state, request signals and Block props in one place. */
import type { ReactNode } from "react";
import type { DatabaseScenario, DatabaseQueryGraph, DatabaseScenarioExecution, DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";

import type { ExplorerMode, ExplorerSelection, ExplorerSession, GraphPosition } from "./explorer-state";

/** @aiUsage Panels that disclose as side regions on wide screens and as bottom drawers on narrow screens. */
export const EXPLORER_PANELS = ["scope", "detail", "results"] as const;

export type ExplorerPanel = typeof EXPLORER_PANELS[number];
export type ExplorerResultView = "records" | "diagnostics";
type ExplorerRunDiagnostics = "metrics" | "metrics-and-plan";

/** @aiPurpose Express a one-shot request from the workspace to a Block without imperative refs. @aiUsage The receiver acts when count changes; the value says what to act on. */
export interface ExplorerSignal<Value> {
  count: number;
  value: Value;
}

/** @aiPurpose Own regions, breakpoints, disclosure and focus return. @aiUsage Keep canvas mounted; drawers never change canvas size or viewport. */
export interface DatabaseExplorerLayoutProps {
  runBar: ReactNode;
  statusStrip: ReactNode;
  scope: ReactNode;
  canvas: ReactNode;
  detail: ReactNode;
  results: ReactNode;
  selectionLabel: string | null;
  resultsAvailable: boolean;
  panelRequest: ExplorerSignal<ExplorerPanel | null> | null;
  selectionSignal: ExplorerSignal<null> | null;
}

export interface QueryRunnerProps {
  scenarios: DatabaseScenario[];
  scenario: DatabaseScenario;
  draft: Record<string, string>;
  pending: boolean;
  error: string | null;
  parametersRequest: ExplorerSignal<null> | null;
  onScenario: (id: string) => void;
  onDraft: (values: Record<string, string>) => void;
  onRun: (diagnostics: ExplorerRunDiagnostics) => void;
  onCancel: () => void;
}

export interface ExecutionSummaryProps {
  execution: DatabaseScenarioExecution | null;
  pending: boolean;
  stale: boolean;
  error: string | null;
  onInspect: () => void;
}

export interface GraphScopeProps {
  schema: DatabaseSchemaGraph;
  queryGraph: DatabaseQueryGraph;
  visibleIds: string[];
  onChange: (ids: string[]) => void;
  onSelect: (id: string) => void;
}

export interface RelationshipCanvasProps {
  mode: ExplorerMode;
  schema: DatabaseSchemaGraph;
  queryGraph: DatabaseQueryGraph;
  session: ExplorerSession;
  locateRequest: ExplorerSignal<ExplorerSelection> | null;
  onMode: (mode: ExplorerMode) => void;
  onSelect: (selection: ExplorerSelection) => void;
  onPositions: (positions: Record<string, GraphPosition>) => void;
  onTogglePin: (id: string) => void;
  onToggleCollapse: (id: string) => void;
  onExpandRecords: () => void;
  onRunWithPlan: () => void;
}

export interface EntityInspectorProps {
  schema: DatabaseSchemaGraph;
  queryGraph: DatabaseQueryGraph;
  execution: DatabaseScenarioExecution | null;
  selection: ExplorerSelection | null;
  canGoBack: boolean;
  onSelect: (selection: ExplorerSelection) => void;
  onBack: () => void;
}

