/** @aiPurpose Build bounded record identities from actual returned rows and registered output provenance. */
import { DATABASE_EXPLORER_LIMITS } from "@xsaas/saas-server/modules/diagnostics/policy/database-explorer.ts";
import type { DatabaseCell, DatabaseScenarioResult } from "../contracts";
import type { DatabaseQueryGraph, DatabaseResultGraph, DatabaseResultNode } from "../explorer-contracts";

/** @aiUsage Only projected complete native primary keys prove entity identity; computed services retain result nodes. */
export function getDatabaseResultGraph({ id, result, queryGraph }: {
  id: string;
  result: DatabaseScenarioResult;
  queryGraph: DatabaseQueryGraph;
}): DatabaseResultGraph {
  const identifiedOccurrences = queryGraph.occurrences.filter((occurrence) => occurrence.identityColumns?.length
    && occurrence.identityColumns.every((column) => queryGraph.outputs.some((output) => output.kind === "column"
      && output.sources.length === 1 && output.sources[0].occurrenceId === occurrence.id && output.sources[0].column === column)));
  if (identifiedOccurrences.length === 0) {
    return unidentifiedResultGraph({ id, result });
  }
  const assembly: ResultGraphAssembly = {
    nodes: new Map(), edges: new Map(), truncated: result.truncated,
    complete: queryGraph.coverage === "complete" && identifiedOccurrences.length === queryGraph.occurrences.length,
  };
  for (const [index, row] of result.rows.entries()) {
    const rowNodes = new Map<string, string>();
    for (const occurrence of identifiedOccurrences) {
      const nodeId = addOccurrenceNode({ assembly, index, row, occurrence, queryGraph });
      if (nodeId !== null) {
        rowNodes.set(occurrence.id, nodeId);
      }
    }
    addRowEdges({ assembly, rowNodes, queryGraph });
  }
  return { nodes: [...assembly.nodes.values()], edges: [...assembly.edges.values()],
    coverage: assembly.truncated || !assembly.complete ? "partial" : "complete", truncated: assembly.truncated };
}

function unidentifiedResultGraph({ id, result }: { id: string; result: DatabaseScenarioResult }): DatabaseResultGraph {
  return { nodes: result.rows.slice(0, DATABASE_EXPLORER_LIMITS.nodes).map((cells, index) => ({
    id: `result-${index}`, kind: id === "billing-balances" ? "computed" : "result", entityId: null,
    occurrenceId: null, identity: null, label: String(cells.id ?? cells.key ?? cells.definitionId ?? index + 1),
    cells, resultRowIndices: [index],
  })), edges: [], coverage: "partial", truncated: result.truncated || result.rows.length > DATABASE_EXPLORER_LIMITS.nodes };
}

function addOccurrenceNode({ assembly, index, row, occurrence, queryGraph }: {
  assembly: ResultGraphAssembly; index: number; row: Record<string, DatabaseCell>;
  occurrence: DatabaseQueryGraph["occurrences"][number]; queryGraph: DatabaseQueryGraph;
}): string | null {
  const outputs = queryGraph.outputs.filter((output) => output.kind === "column" && output.sources[0]?.occurrenceId === occurrence.id);
  const cells: Record<string, DatabaseCell> = {};
  for (const output of outputs) {
    cells[output.sources[0].column] = row[output.key];
  }
  const identityColumns = occurrence.identityColumns ?? [];
  if (identityColumns.length === 0 || identityColumns.some((column) => cells[column] === null || cells[column] === undefined)) {
    const absentLeftJoin = queryGraph.joins.some((join) => join.type === "left" && join.toOccurrenceId === occurrence.id)
      && identityColumns.every((column) => cells[column] === null);
    if (!absentLeftJoin) {
      assembly.complete = false;
    }
    return null;
  }
  const values = identityColumns.map((column) => cells[column]);
  const nodeId = JSON.stringify([occurrence.id, identityColumns, values]);
  const existing = assembly.nodes.get(nodeId);
  if (existing) {
    existing.resultRowIndices.push(index);
  } else if (assembly.nodes.size < DATABASE_EXPLORER_LIMITS.nodes) {
    assembly.nodes.set(nodeId, { id: nodeId, kind: "entity", entityId: occurrence.entityId, occurrenceId: occurrence.id,
      identity: { columns: identityColumns, values }, label: String(cells.name ?? cells.email ?? cells.id ?? values.join(" / ")),
      cells, resultRowIndices: [index] });
  } else {
    assembly.truncated = true;
    return null;
  }
  return nodeId;
}

function addRowEdges({ assembly, rowNodes, queryGraph }: {
  assembly: ResultGraphAssembly; rowNodes: Map<string, string>; queryGraph: DatabaseQueryGraph;
}) {
  for (const join of queryGraph.joins) {
    const from = rowNodes.get(join.fromOccurrenceId);
    const to = rowNodes.get(join.toOccurrenceId);
    if (!from || !to) {
      continue;
    }
    const edgeId = JSON.stringify([join.id, from, to]);
    if (assembly.edges.has(edgeId)) {
      continue;
    }
    if (assembly.edges.size >= DATABASE_EXPLORER_LIMITS.edges) {
      assembly.truncated = true;
      continue;
    }
    assembly.edges.set(edgeId, { id: edgeId, from, to, role: join.id, schemaRelationId: join.schemaRelationId });
  }
}

interface ResultGraphAssembly {
  nodes: Map<string, DatabaseResultNode>;
  edges: Map<string, DatabaseResultGraph["edges"][number]>;
  complete: boolean;
  truncated: boolean;
}
