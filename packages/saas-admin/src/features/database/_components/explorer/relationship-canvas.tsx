/** @aiPurpose Render schema, query roles, loaded records and statement plans with bounded React Flow diagrams. */
"use client";
import { clientAdminDatabaseExplorerMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { graphlib, layout as layoutGraph } from "@dagrejs/dagre";
import { Background, Controls, Handle, Position, ReactFlow, type Edge, type Node, type NodeProps, type NodeChange, type ReactFlowInstance } from "@xyflow/react";
import { Button, Empty, Segmented, Space, Tag, Tooltip, Typography } from "antd";
import { CredentialIcon as KeyRound, RelationshipIcon as Link2 } from "@xsaas/ui/assets/families/icons/subjects.ts";
import { FitCanvasIcon as Minimize2, PinIcon as Pin } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useTheme } from "next-themes";
import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import { useIsClient } from "usehooks-ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseQueryGraph, DatabaseQueryPlanNode, DatabaseSchemaEntity, DatabaseSchemaGraph } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { cardinalityText } from "./execution-details";
import { EXPLORER_MODES, selectResultGraph, type ExplorerMode, type ExplorerSelection, type ExplorerSession, type GraphPosition } from "./explorer-state";
import type { RelationshipCanvasProps } from "./workspace-contract";
import { formatCell } from "./result-records";
import "@xyflow/react/dist/style.css";

const NODE_WIDTH = 272;
const NODE_HEADER_HEIGHT = 86;
const NODE_FIELD_HEIGHT = 28;
const NODE_VISIBLE_FIELDS = 8;
const LOCALIZED_NODE_ROLES = ["team", "membership", "member", "inviter", "pending-job", "service-source"] as const;
const NODE_METADATA_FIELDS = new Set(["id", "createdAt", "updatedAt", "updateCounter"]);
const LAYOUT_NODE_GAP = 48;
const LAYOUT_RANK_GAP = 96;
const GRAPH_MIN_ZOOM = 0.15;
const GRAPH_MAX_ZOOM = 1.8;
const GRAPH_FIT_PADDING = 0.12;
const GRAPH_READABLE_ZOOM = 0.65;
const NODE_TYPES = { explorer: ExplorerGraphNode };

/** @aiPurpose Preserve diagram positions while changing local view and selected records. @aiUsage Network activity is limited to the explicit onRunWithPlan action when a plan has not been collected. */
export function RelationshipCanvasBlock({ mode, schema, queryGraph, session, onMode, onSelect, onPositions, onTogglePin, onToggleCollapse, onExpandRecords, onRunWithPlan, locateRequest }: RelationshipCanvasProps) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const colorMode = useCanvasColorMode();
  const { flow, container, model, automaticPositions, savedPositions } = useCanvasDiagram({ mode, schema, queryGraph, session, locateRequest });
  const nodes = createFlowNodes({ model, session, savedPositions, automaticPositions, onSelect, onPositions, onTogglePin, onToggleCollapse });
  const edges: ExplorerEdge[] = model.edges.map((edge) => ({ ...edge, ariaLabel: edge.label, selected: isSelected({ selection: session.selection, target: edge.selection }), data: { selection: edge.selection } }));
  const execution = session.execution;

  return (
    <section className="explorer-relationship-canvas" aria-label={t.canvas()} data-pending={session.pendingRequestId !== null}>
      <div className="explorer-canvas-toolbar">
        <div className="explorer-canvas-mode"><Segmented<ExplorerMode> aria-label={t.graphMode()} value={mode} options={EXPLORER_MODES.map((value) => ({ value, label: t.format(`modes.${value}`) }))} onChange={onMode} /></div>
        <Space wrap>
          <Tooltip title={t.autoLayout()}><Button size="small" aria-label={t.autoLayout()} icon={<Minimize2 className="explorer-icon" aria-hidden="true" />} onClick={() => {
            onPositions(layoutPositionsWithPinned({ automaticPositions, savedPositions, pinnedIds: session.pinnedIds }));
          }} /></Tooltip>
          {mode === "data" && model.hiddenCount > 0 && <Button size="small" onClick={onExpandRecords}>{t.expandLoaded( { count: model.hiddenCount })}</Button>}
        </Space>
      </div>
      <CanvasLegend mode={mode} model={model} execution={execution} />
      <div className="explorer-flow" ref={container}>
        {nodes.length > 0 ? <ReactFlow<ExplorerNode, ExplorerEdge> key={mode} nodes={nodes} edges={edges} nodeTypes={NODE_TYPES}
          colorMode={colorMode} fitView fitViewOptions={{ padding: GRAPH_FIT_PADDING, minZoom: GRAPH_READABLE_ZOOM }} nodesConnectable={false} edgesReconnectable={false} minZoom={GRAPH_MIN_ZOOM} maxZoom={GRAPH_MAX_ZOOM}
          onInit={(instance) => {
            flow.current = instance;
            const root = mode === "query" ? queryGraph.rootOccurrenceId : model.nodes[0]?.id;
            if (root) {
              requestAnimationFrame(() => {
                void instance.fitView({ nodes: [{ id: root }], padding: GRAPH_FIT_PADDING, minZoom: 1, maxZoom: 1 });
              });
            }
          }}
          onNodesChange={(changes) => {
            const positions = changedPositions({ changes, savedPositions });
            if (positions) {
              onPositions(positions);
            }
          }}
          onNodeClick={(_event, node) => {
            onSelect(node.data.selection);
          }}
          onEdgeClick={(_event, edge) => {
            if (edge.data) {
              onSelect(edge.data.selection);
            }
          }}
          ariaLabelConfig={{
            "node.a11yDescription.default": t.nodeA11y(), "node.a11yDescription.keyboardDisabled": t.nodeA11y(),
            "edge.a11yDescription.default": t.edgeA11y(), "controls.zoomIn.ariaLabel": t.zoomIn(),
            "controls.zoomOut.ariaLabel": t.zoomOut(), "controls.fitView.ariaLabel": t.fitView(),
            "controls.interactive.ariaLabel": t.toggleInteraction(),
          }}>
          <Background /><Controls showInteractive={false} fitViewOptions={{ padding: GRAPH_FIT_PADDING, minZoom: GRAPH_READABLE_ZOOM }} />
        </ReactFlow> : <CanvasEmpty mode={mode} execution={execution} pending={session.pendingRequestId !== null} onRunWithPlan={onRunWithPlan} />}
      </div>
    </section>
  );
}

function useCanvasColorMode(): "dark" | "light" {
  const { resolvedTheme } = useTheme();
  const isClient = useIsClient();
  return isClient && resolvedTheme === "dark" ? "dark" : "light";
}

function useCanvasDiagram({ mode, schema, queryGraph, session, locateRequest }: Pick<RelationshipCanvasProps, "mode" | "schema" | "queryGraph" | "session" | "locateRequest">) {
  const flow = useRef<ReactFlowInstance<ExplorerNode, ExplorerEdge> | null>(null);
  const container = useRef<HTMLDivElement>(null);
  const [vertical, setVertical] = useState(false);
  const handledLocate = useRef<typeof locateRequest>(null);
  useEffect(() => {
    setVertical(window.matchMedia("(max-width: 767px)").matches);
  }, []);
  const model = useMemo(() => buildDiagram({ mode, schema, queryGraph, session }), [mode, schema, queryGraph, session.execution, session.visibleEntityIds, session.selectedRow, session.selectedStatementId, session.expandedRecords]);
  const automaticPositions = useMemo(() => arrangeDiagram({ model, vertical }), [model, vertical]);
  const savedPositions = session.positions[mode] ?? {};

  useEffect(() => {
    locateGraphTarget({ locateRequest, handledLocate, flow, container, model, savedPositions, automaticPositions });
  }, [locateRequest, model, savedPositions, automaticPositions]);

  return { flow, container, model, automaticPositions, savedPositions };
}

function ExplorerGraphNode({ id, data, selected }: NodeProps<ExplorerNode>) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const fields = data.collapsed ? [] : data.fields.slice(0, NODE_VISIBLE_FIELDS);
  return (
    <article aria-current={selected ? "true" : undefined} className={`explorer-graph-node${selected ? " explorer-graph-node-selected" : ""}${data.scope === "query" ? " explorer-graph-node-query" : ""}`}>
      <Handle type="target" position={Position.Left} />
      <header className="explorer-graph-node-heading">
        <button type="button" className="nodrag explorer-node-title" onClick={(event) => {
          event.stopPropagation();
          event.currentTarget.focus({ preventScroll: true });
          data.onSelect(data.selection);
        }}><strong title={data.title}>{data.title}</strong><code title={data.subtitle}>{data.subtitle}</code></button>
        <Space size="small">
          <Tooltip title={t.format(data.pinned ? "unpin" : "pin")}><button type="button" className="nodrag explorer-node-action" aria-label={t.format(data.pinned ? "unpin" : "pin")} aria-pressed={data.pinned} onClick={(event) => {
            event.stopPropagation();
            data.onTogglePin(id);
          }}><Pin aria-hidden="true" className="explorer-icon" /></button></Tooltip>
          <Tooltip title={t.format(data.collapsed ? "expandNode" : "collapseNode")}><button type="button" className="nodrag explorer-node-action" aria-label={t.format(data.collapsed ? "expandNode" : "collapseNode")} aria-expanded={!data.collapsed} onClick={(event) => {
            event.stopPropagation();
            data.onToggleCollapse(id);
          }}><Minimize2 aria-hidden="true" className="explorer-icon" /></button></Tooltip>
        </Space>
      </header>
      <GraphNodeContext data={data} />
      {fields.map((field) => <GraphNodeField key={field.name} field={field} onSelect={data.onSelect} />)}
      {!data.collapsed && data.fields.length > fields.length && <button type="button" className="nodrag explorer-node-field" onClick={(event) => {
        event.stopPropagation();
        data.onSelect(data.selection);
      }}>{t.moreFields( { count: data.fields.length - fields.length })}</button>}
      <Handle type="source" position={Position.Right} />
    </article>
  );
}

function CanvasEmpty({ mode, execution, pending, onRunWithPlan }: {
  mode: ExplorerMode; execution: ExplorerSession["execution"]; pending: boolean; onRunWithPlan: () => void;
}) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  const planNotRequested = mode === "plan" && execution?.diagnostics.planCoverage === "not_requested";
  return <div className="explorer-canvas-empty"><Empty description={t.format(planNotRequested ? "planNotCollected" : mode === "plan" ? "noPlan" : mode === "data" ? "noGraphData" : "noEntities")} />
    {planNotRequested && <Button onClick={onRunWithPlan} disabled={pending}>{t.rerunWithPlan()}</Button>}
  </div>;
}

function CanvasLegend({ mode, model, execution }: { mode: ExplorerMode; model: Diagram; execution: ExplorerSession["execution"] }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <details className="explorer-canvas-legend">
    <summary>{t.legend()}</summary>
    <Space wrap className="explorer-canvas-legend-content">
    <Tag><KeyRound aria-hidden="true" className="explorer-icon" /> {t.primaryKey()}</Tag>
    <Tag><Link2 aria-hidden="true" className="explorer-icon" /> {t.foreignKey()}</Tag>
    {mode === "structure" && <Typography.Text type="secondary">{t.cardinalityLegend()}</Typography.Text>}
    {mode === "query" && <Typography.Text type="secondary">{t.queryGraphHint()}</Typography.Text>}
    {mode === "data" && <Typography.Text type="secondary">{t.graphCoverage( { coverage: t.format(`coverage.${execution?.graph.coverage ?? "unavailable"}`), shown: model.nodes.length, hidden: model.hiddenCount })}</Typography.Text>}
    {mode === "plan" && <Typography.Text type="secondary">{t.planEvidenceHint()}</Typography.Text>}
    {model.truncated && <Tag>{t.graphBudget( { nodes: DATABASE_EXPLORER_LIMITS.nodes, edges: DATABASE_EXPLORER_LIMITS.edges })}</Tag>}
    </Space>
  </details>;
}

function GraphNodeContext({ data }: { data: ExplorerNodeData }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <div className="explorer-node-kind">{t.format(`nodeKind.${data.kind}`)}{data.alias && <Tag>{data.alias}</Tag>}<GraphNodeProvenance data={data} /></div>;
}

function GraphNodeProvenance({ data }: { data: ExplorerNodeData }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  if (data.scope) {
    return <Tag>{t.format(data.scope === "query" ? "queryRelated" : "contextEntity")}</Tag>;
  }
  if (data.mapping) {
    return <Tag>{t.format(`mappingValue.${data.mapping}`)}</Tag>;
  }
  if (data.role) {
    const localizedRole = LOCALIZED_NODE_ROLES.find((role) => role === data.role);
    return <Tag>{localizedRole ? t.roles[localizedRole]() : data.role}</Tag>;
  }
  return null;
}

function GraphNodeField({ field, onSelect }: { field: DiagramField; onSelect: RelationshipCanvasProps["onSelect"] }) {
  const t = useMessages(clientAdminDatabaseExplorerMessages);
  return <button type="button" className="nodrag explorer-node-field" aria-label={`${field.label} ${field.value ?? field.name}: ${t.inspectField({ field: field.name })}${field.output ? ` · ${t.outputField()}` : ""}`} onClick={(event) => {
    event.stopPropagation();
    onSelect(field.selection);
  }}>
    <span>{field.primaryKey && <KeyRound aria-hidden="true" className="explorer-icon" />}{field.reference && <Link2 aria-hidden="true" className="explorer-icon" />}<span title={field.label}>{field.output && <><span role="img" aria-label={t.outputField()}>↗</span>{" "}</>}{field.label}</span></span>{" "}
    <code title={field.value ?? field.name}>{field.value ?? field.name}</code>
  </button>;
}

function createFlowNodes({ model, session, savedPositions, automaticPositions, onSelect, onPositions, onTogglePin, onToggleCollapse }: Pick<RelationshipCanvasProps, "session" | "onSelect" | "onPositions" | "onTogglePin" | "onToggleCollapse"> & {
  model: Diagram; savedPositions: Record<string, GraphPosition>; automaticPositions: Record<string, GraphPosition>;
}): ExplorerNode[] {
  return model.nodes.map((node) => ({
    id: node.id, type: "explorer", position: savedPositions[node.id] ?? automaticPositions[node.id] ?? { x: 0, y: 0 },
    draggable: !session.pinnedIds.includes(node.id), selected: isSelected({ selection: session.selection, target: node.selection }),
    ariaLabel: node.title,
    data: { ...node, onSelect, onTogglePin: (id) => {
      if (!session.pinnedIds.includes(id)) {
        onPositions({ ...savedPositions, [id]: savedPositions[id] ?? automaticPositions[id] ?? { x: 0, y: 0 } });
      }
      onTogglePin(id);
    }, onToggleCollapse, pinned: session.pinnedIds.includes(node.id), collapsed: session.collapsedIds.includes(node.id) },
  }));
}

function layoutPositionsWithPinned({ automaticPositions, savedPositions, pinnedIds }: {
  automaticPositions: Record<string, GraphPosition>; savedPositions: Record<string, GraphPosition>; pinnedIds: string[];
}) {
  const positions = { ...automaticPositions };
  for (const id of pinnedIds) {
    if (savedPositions[id]) {
      positions[id] = savedPositions[id];
    }
  }
  return positions;
}

function changedPositions({ changes, savedPositions }: { changes: NodeChange<ExplorerNode>[]; savedPositions: Record<string, GraphPosition> }) {
  const positions = { ...savedPositions };
  let changed = false;
  for (const change of changes) {
    if (change.type === "position" && change.position) {
      positions[change.id] = change.position;
      changed = true;
    }
  }
  return changed ? positions : null;
}

function locateGraphTarget({ locateRequest, handledLocate, flow, container, model, savedPositions, automaticPositions }: {
  locateRequest: RelationshipCanvasProps["locateRequest"];
  handledLocate: RefObject<RelationshipCanvasProps["locateRequest"]>;
  flow: RefObject<ReactFlowInstance<ExplorerNode, ExplorerEdge> | null>; container: RefObject<HTMLDivElement | null>;
  model: Diagram; savedPositions: Record<string, GraphPosition>; automaticPositions: Record<string, GraphPosition>;
}) {
  if (!locateRequest || handledLocate.current === locateRequest || !flow.current) {
    return;
  }
  const target = model.nodes.find((node) => isSelected({ selection: locateRequest.value, target: node.selection }));
  if (!target) {
    return;
  }
  handledLocate.current = locateRequest;
  const position = savedPositions[target.id] ?? automaticPositions[target.id];
  if (position) {
    void flow.current.setCenter(position.x + NODE_WIDTH / 2, position.y + NODE_HEADER_HEIGHT / 2, { zoom: flow.current.getZoom() });
    requestAnimationFrame(() => {
      container.current?.querySelector<HTMLElement>(".react-flow__node.selected")?.focus({ preventScroll: true });
    });
  }
}

function buildDiagram({ mode, schema, queryGraph, session }: { mode: ExplorerMode; schema: DatabaseSchemaGraph; queryGraph: DatabaseQueryGraph; session: ExplorerSession }): Diagram {
  const entities = new Map(schema.entities.map((entity) => [entity.id, entity]));
  if (mode === "data") {
    const graph = session.execution?.graph;
    if (!graph) {
      return { nodes: [], edges: [], hiddenCount: 0, truncated: false };
    }
    const focused = selectResultGraph({ graph, row: session.selectedRow, expanded: session.expandedRecords });
    return {
      nodes: focused.nodes.map((record) => {
        const entity = record.entityId ? entities.get(record.entityId) : undefined;
        return {
          id: record.id, title: record.label, subtitle: entity?.name ?? record.id, kind: record.kind, role: queryGraph.occurrences.find((occurrence) => occurrence.id === record.occurrenceId)?.role,
          selection: { kind: "record", id: record.id }, fields: Object.entries(record.cells).sort(([left], [right]) => Number(NODE_METADATA_FIELDS.has(left)) - Number(NODE_METADATA_FIELDS.has(right))).map(([name, value]) => {
            const column = entity?.columns.find((item) => item.name === name);
          return { name, label: column?.label ?? name, value: formatCell(value), primaryKey: column?.primaryKey, reference: Boolean(column?.references), selection: { kind: "column", entityId: record.entityId ?? "", column: name, recordId: record.id } };
          })
        };
      }), edges: focused.edges.map((edge) => ({ id: edge.id, source: edge.from, target: edge.to, label: edge.role, selection: { kind: "relation", id: edge.id, source: "result" } })), hiddenCount: focused.hiddenCount, truncated: focused.truncated
    };
  }
  if (mode === "plan") {
    const plans = session.execution?.diagnostics.plans.filter((plan) => !session.selectedStatementId || plan.statementId === session.selectedStatementId) ?? [];
    const planNodes = plans.flatMap((plan) => plan.nodes).slice(0, DATABASE_EXPLORER_LIMITS.nodes);
    const ids = new Set(planNodes.map((node) => node.id));
    return {
      nodes: planNodes.map((node) => ({ id: node.id, title: node.kind.toUpperCase(), subtitle: node.indexName ?? node.detail, kind: "plan", selection: { kind: "plan-node", id: node.id }, fields: [], mapping: node.mapping })),
      edges: planNodes.filter((node) => node.parentId && ids.has(node.parentId)).map<DiagramEdge>((node) => ({ id: `plan:${node.id}`, source: node.parentId!, target: node.id, label: "", selection: { kind: "plan-node", id: node.id } })).slice(0, DATABASE_EXPLORER_LIMITS.edges), hiddenCount: plans.reduce((sum, plan) => sum + plan.nodes.length, 0) - planNodes.length, truncated: plans.some((plan) => plan.state === "partial") || plans.reduce((sum, plan) => sum + plan.nodes.length, 0) > planNodes.length
    };
  }
  if (mode === "query") {
    const nodes: DiagramNode[] = queryGraph.occurrences.slice(0, DATABASE_EXPLORER_LIMITS.nodes).map((occurrence) => {
      const entity = entities.get(occurrence.entityId);
      const { relevantColumns, outputColumns } = occurrenceColumnSets({ queryGraph, occurrenceId: occurrence.id });
      return { id: occurrence.id, title: entity?.label ?? occurrence.entityId, subtitle: occurrence.entityId, alias: occurrence.alias, role: occurrence.role, kind: "occurrence", selection: { kind: "entity", id: occurrence.entityId }, fields: entityFields({ entity, relevantColumns, outputColumns }) };
    });
    return boundedDiagram({ nodes, edges: queryGraph.joins.map((join) => ({ id: join.id, source: join.fromOccurrenceId, target: join.toOccurrenceId, label: `${join.type.toUpperCase()} · ${join.fieldPairs.map((pair) => `${pair.from} → ${pair.to}`).join(", ")}`, selection: { kind: "relation", id: join.id, source: "query" } })), total: queryGraph.occurrences.length });
  }
  const queryEntityIds = new Set(queryGraph.occurrences.map((occurrence) => occurrence.entityId));
  const nodes: DiagramNode[] = schema.entities.filter((entity) => session.visibleEntityIds.includes(entity.id)).slice(0, DATABASE_EXPLORER_LIMITS.nodes).map((entity) => ({ id: entity.id, title: entity.label, subtitle: entity.name, kind: "entity", scope: queryEntityIds.has(entity.id) ? "query" : "context", selection: { kind: "entity", id: entity.id }, fields: entityFields({ entity }) }));
  return boundedDiagram({ nodes, edges: schema.relations.map((relation) => ({ id: relation.id, source: relation.fromEntityId, target: relation.toEntityId, label: `${relation.role} · ${cardinalityText(relation.fromPerTo)} ↔ ${cardinalityText(relation.toPerFrom)}`, selection: { kind: "relation", id: relation.id, source: "schema" } })), total: session.visibleEntityIds.length });
}

function occurrenceColumnSets({ queryGraph, occurrenceId }: { queryGraph: DatabaseQueryGraph; occurrenceId: string }) {
  const outputColumns = new Set(queryGraph.outputs.flatMap((output) => output.sources.filter((source) => source.occurrenceId === occurrenceId).map((source) => source.column)));
  const expressionColumns = [...(queryGraph.conditions ?? []), ...(queryGraph.ordering ?? [])].flatMap((expression) =>
    expression.sources.filter((source) => source.occurrenceId === occurrenceId).map((source) => source.column));
  const joinColumns = queryGraph.joins.flatMap((join) => join.fieldPairs.flatMap((pair) => {
    const columns: string[] = [];
    if (join.fromOccurrenceId === occurrenceId) {
      columns.push(pair.from);
    }
    if (join.toOccurrenceId === occurrenceId) {
      columns.push(pair.to);
    }
    return columns;
  }));
  return { outputColumns, relevantColumns: new Set([...outputColumns, ...expressionColumns, ...joinColumns]) };
}

function entityFields({ entity, relevantColumns, outputColumns }: { entity?: DatabaseSchemaEntity; relevantColumns?: Set<string>; outputColumns?: Set<string> }): DiagramField[] {
  if (!entity) {
    return [];
  }
  return entity.columns.filter((column) => !relevantColumns || relevantColumns.has(column.name))
    .sort((left, right) => Number(outputColumns?.has(right.name) ?? false) - Number(outputColumns?.has(left.name) ?? false) || Number(NODE_METADATA_FIELDS.has(left.name)) - Number(NODE_METADATA_FIELDS.has(right.name))).map((column) => ({ value: column.dataType, output: outputColumns?.has(column.name), name: column.name, label: column.label, primaryKey: column.primaryKey, reference: Boolean(column.references), selection: { kind: "column", entityId: entity.id, column: column.name } }));
}

function boundedDiagram({ nodes, edges, total }: { nodes: DiagramNode[]; edges: DiagramEdge[]; total: number }): Diagram {
  const ids = new Set(nodes.map((node) => node.id));
  const connected = edges.filter((edge) => ids.has(edge.source) && ids.has(edge.target));
  return { nodes, edges: connected.slice(0, DATABASE_EXPLORER_LIMITS.edges), hiddenCount: total - nodes.length, truncated: total > nodes.length || connected.length > DATABASE_EXPLORER_LIMITS.edges };
}

function arrangeDiagram({ model, vertical }: { model: Diagram; vertical: boolean }): Record<string, GraphPosition> {
  const graph = new graphlib.Graph();
  graph.setGraph({ rankdir: vertical ? "TB" : "LR", nodesep: LAYOUT_NODE_GAP, ranksep: LAYOUT_RANK_GAP });
  graph.setDefaultEdgeLabel(() => ({}));
  for (const node of model.nodes) {
    graph.setNode(node.id, { width: NODE_WIDTH, height: NODE_HEADER_HEIGHT + Math.min(node.fields.length, NODE_VISIBLE_FIELDS) * NODE_FIELD_HEIGHT });
  }
  for (const edge of model.edges) {
    graph.setEdge(edge.source, edge.target);
  }
  layoutGraph(graph);
  return Object.fromEntries(model.nodes.map((node) => {
    const position = graph.node(node.id) as { x: number; y: number; width: number; height: number };
    return [node.id, { x: position.x - position.width / 2, y: position.y - position.height / 2 }];
  }));
}

function isSelected({ selection, target }: { selection: ExplorerSelection | null; target: ExplorerSelection }): boolean {
  if (selection?.kind === "column") {
    return target.kind === "record" ? target.id === selection.recordId : target.kind === "entity" && target.id === selection.entityId;
  }
  return selection?.kind === target.kind && "id" in selection && "id" in target && selection.id === target.id;
}

interface Diagram { nodes: DiagramNode[]; edges: DiagramEdge[]; hiddenCount: number; truncated: boolean }
interface DiagramNode { id: string; title: string; subtitle: string; kind: "entity" | "computed" | "result" | "occurrence" | "plan"; scope?: "query" | "context"; role?: string; alias?: string; mapping?: DatabaseQueryPlanNode["mapping"]; selection: ExplorerSelection; fields: DiagramField[] }
interface DiagramField { name: string; label: string; value?: string; output?: boolean; primaryKey?: boolean; reference?: boolean; selection: ExplorerSelection }
interface DiagramEdge { id: string; source: string; target: string; label: string; selection: ExplorerSelection }
interface ExplorerNodeData extends Record<string, unknown>, DiagramNode {
  pinned: boolean;
  collapsed: boolean;
  onSelect: (selection: ExplorerSelection) => void;
  onTogglePin: (id: string) => void;
  onToggleCollapse: (id: string) => void;
}
type ExplorerNode = Node<ExplorerNodeData, "explorer">;
type ExplorerEdge = Edge<{ selection: ExplorerSelection }>;
