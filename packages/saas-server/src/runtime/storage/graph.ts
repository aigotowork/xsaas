/** @aiPurpose Derive query provenance from the same native Drizzle config that compiles the executed SQL. */
import "server-only";
import { getColumnTable, getTableName, is, Param, Placeholder, SQL, StringChunk } from "drizzle-orm";
import { getTableConfig, SQLiteColumn, SQLiteDialect, SQLiteTable, type SQLiteSelectConfig } from "drizzle-orm/sqlite-core";
import type { DatabaseQueryGraph } from "@xsaas/saas-server/modules/administration/database-inspector/explorer-contracts.ts";
import { getDatabaseRelationId } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import type { RepositorySelect } from "./select";

const dialect = new SQLiteDialect();
const DRIZZLE_ORIGINAL_NAME = Symbol.for("drizzle:OriginalName");
export interface QueryRole { id: string; role: string; joinId?: string; }

/** @aiPurpose Derive roles, joins, output sources and condition fields without a second query description. @aiUsage Unsupported joins, subqueries and expressions retain partial coverage. */
export function describeRepositorySelect({ select, roles = {} }: { select: RepositorySelect; roles?: Record<string, QueryRole> }): DatabaseQueryGraph {
  const config = select.query._.config;
  let complete = !config.withList?.length && !config.setOperators.length && !config.groupBy?.length && !config.having;
  const tables = [config.table, ...(config.joins ?? []).map((join) => join.table)];
  const occurrences = tables.flatMap((table) => {
    if (!is(table, SQLiteTable)) {
      complete = false;
      return [];
    }
    const alias = getTableName(table);
    const entityId = physicalTableName(table);
    const keys = getTableConfig(table);
    const identityColumns = [...new Set([...keys.columns.filter((column) => column.primary).map((column) => column.name),
      ...keys.primaryKeys.flatMap((key) => key.columns.map((column) => column.name))])];
    return [{ id: roles[alias]?.id ?? alias, entityId, alias, role: roles[alias]?.role ?? alias, identityColumns }];
  });
  function source(column: SQLiteColumn) {
    const occurrence = occurrences.find((item) => item.alias === getTableName(getColumnTable(column)));
    if (!occurrence) {
      complete = false;
      return [];
    }
    return [{ occurrenceId: occurrence.id, column: column.name }];
  }
  const connection = describeJoins({ config, occurrences, tables, roles });
  complete &&= connection.complete;
  const outputs = Object.entries(config.fields).map(([key, field]) => {
    const columns = referencedColumns(field);
    const direct = isColumnProjection(field);
    if (!direct) {
      complete = false;
    }
    return { key, kind: direct ? "column" as const : "computed" as const, sources: columns.flatMap(source) };
  });
  const expression = (value: SQL | SQLiteColumn | SQL.Aliased) => {
    if (!hasCompleteExpressionSources(value)) {
      complete = false;
    }
    return { sql: dialect.sqlToQuery(is(value, SQL.Aliased) ? value.sql : is(value, SQLiteColumn) ? new SQL([value]) : value).sql,
      sources: referencedColumns(value).flatMap(source) };
  };
  const conditions = config.where ? [expression(config.where)] : [];
  const ordering = (config.orderBy ?? []).map(expression);
  return { rootOccurrenceId: occurrences[0]?.id ?? null, occurrences, joins: connection.joins, outputs,
    conditions, ordering, coverage: complete ? "complete" : "partial" };
}

function describeJoins({ config, occurrences, tables, roles }: {
  config: SQLiteSelectConfig; occurrences: DatabaseQueryGraph["occurrences"];
  tables: SQLiteSelectConfig["table"][]; roles: Record<string, QueryRole>;
}) {
  const joins: DatabaseQueryGraph["joins"] = [];
  let complete = true;
  for (const join of config.joins ?? []) {
    const description = describeJoin({ join, occurrences, tables, roles });
    joins.push(...description.joins);
    if (!description.complete) {
      complete = false;
    }
  }
  return { joins, complete };
}

function describeJoin({ join, occurrences, tables, roles }: {
  join: NonNullable<SQLiteSelectConfig["joins"]>[number]; occurrences: DatabaseQueryGraph["occurrences"];
  tables: SQLiteSelectConfig["table"][]; roles: Record<string, QueryRole>;
}): { joins: DatabaseQueryGraph["joins"]; complete: boolean } {
  const to = occurrences.find((item) => item.alias === join.alias);
  if (!to || (join.joinType !== "inner" && join.joinType !== "left") || !isEqualityConjunction(join.on)) {
    return { joins: [], complete: false };
  }
  const joinType = join.joinType;
  const { grouped, complete } = groupJoinFields({ pairs: equalityPairs(join.on), occurrences, to });
  const joins = [...grouped].flatMap(([fromId, fieldPairs]) => {
    const from = occurrences.find((item) => item.id === fromId);
    if (!from) {
      return [];
    }
    return [{ id: roles[to.alias]?.joinId ?? `${from.id}->${to.id}`, fromOccurrenceId: from.id, toOccurrenceId: to.id,
      type: joinType, fieldPairs, schemaRelationId: findSchemaRelation({ from, to, fieldPairs, tables }) }];
  });
  return { joins, complete: complete && grouped.size > 0 };
}

function groupJoinFields({ pairs, occurrences, to }: {
  pairs: [SQLiteColumn, SQLiteColumn][]; occurrences: DatabaseQueryGraph["occurrences"];
  to: DatabaseQueryGraph["occurrences"][number];
}) {
  const grouped = new Map<string, { from: string; to: string }[]>();
  let complete = true;
  for (const [left, right] of pairs) {
    const leftOccurrence = occurrences.find((item) => item.alias === getTableName(getColumnTable(left)));
    const rightOccurrence = occurrences.find((item) => item.alias === getTableName(getColumnTable(right)));
    if (!leftOccurrence || !rightOccurrence) {
      complete = false;
      continue;
    }
    const leftSource = { occurrenceId: leftOccurrence.id, column: left.name };
    const rightSource = { occurrenceId: rightOccurrence.id, column: right.name };
    const [fromSource, toSource] = leftSource.occurrenceId === to.id ? [rightSource, leftSource] : [leftSource, rightSource];
    if (toSource.occurrenceId !== to.id || fromSource.occurrenceId === to.id) {
      complete = false;
      continue;
    }
    const fields = grouped.get(fromSource.occurrenceId) ?? [];
    fields.push({ from: fromSource.column, to: toSource.column });
    grouped.set(fromSource.occurrenceId, fields);
  }
  return { grouped, complete };
}

function physicalTableName(table: SQLiteTable): string {
  // Drizzle's BaseName omits sqliteTableCreator prefixes; OriginalName survives aliases.
  if (!(DRIZZLE_ORIGINAL_NAME in table) || typeof table[DRIZZLE_ORIGINAL_NAME] !== "string") {
    throw new Error("Unsupported Drizzle table metadata.");
  }
  return table[DRIZZLE_ORIGINAL_NAME];
}

function hasCompleteExpressionSources(value: unknown): boolean {
  if (is(value, SQLiteColumn) || is(value, Param) || is(value, Placeholder)) {
    return true;
  }
  if (is(value, SQL.Aliased)) {
    return hasCompleteExpressionSources(value.sql);
  }
  if (is(value, SQL)) {
    return value.queryChunks.every(hasCompleteExpressionSources);
  }
  if (is(value, StringChunk)) {
    return /^(?:\s|[(),=<>!+*/%-]|\b(?:and|or|not|is|null|in|like|between|asc|desc|escape|glob)\b)*$/i.test(value.value.join(""));
  }
  if (Array.isArray(value)) {
    return value.every(hasCompleteExpressionSources);
  }
  return value === undefined;
}

function findSchemaRelation({ from, to, fieldPairs, tables }: {
  from: DatabaseQueryGraph["occurrences"][number]; to: DatabaseQueryGraph["occurrences"][number];
  fieldPairs: { from: string; to: string }[]; tables: import("drizzle-orm/sqlite-core").SQLiteSelectConfig["table"][];
}): string | null {
  for (const [owner, target, pairs] of [[from, to, fieldPairs], [to, from, fieldPairs.map((pair) => ({ from: pair.to, to: pair.from }))]] as const) {
    const table = tables.find((item) => is(item, SQLiteTable) && getTableName(item) === owner.alias);
    if (!is(table, SQLiteTable)) {
      continue;
    }
    for (const key of getTableConfig(table).foreignKeys) {
      const reference = key.reference();
      if (getTableName(reference.foreignTable) === target.entityId && reference.columns.length === pairs.length
        && reference.columns.every((column, index) => pairs.some((pair) => pair.from === column.name && pair.to === reference.foreignColumns[index].name))) {
        return getDatabaseRelationId({ fromEntityId: owner.entityId, fromColumns: reference.columns.map((column) => column.name),
          toEntityId: target.entityId, toColumns: reference.foreignColumns.map((column) => column.name) });
      }
    }
  }
  return null;
}

function referencedColumns(value: unknown): SQLiteColumn[] {
  if (is(value, SQLiteColumn)) {
    return [value];
  }
  if (is(value, SQL.Aliased)) {
    return referencedColumns(value.sql);
  }
  if (is(value, SQL)) {
    return value.queryChunks.flatMap(referencedColumns);
  }
  if (Array.isArray(value)) {
    return value.flatMap(referencedColumns);
  }
  return [];
}

function equalityPairs(value: unknown): [SQLiteColumn, SQLiteColumn][] {
  if (!is(value, SQL)) {
    return [];
  }
  const chunks = value.queryChunks.filter((chunk) => !is(chunk, StringChunk) || chunk.value.join("").trim() !== "");
  if (chunks.length === 3 && is(chunks[0], SQLiteColumn) && is(chunks[1], StringChunk) && chunks[1].value.join("").trim() === "=" && is(chunks[2], SQLiteColumn)) {
    return [[chunks[0], chunks[2]]];
  }
  return value.queryChunks.flatMap(equalityPairs);
}

function isEqualityConjunction(value: unknown): boolean {
  if (!is(value, SQL)) {
    return false;
  }
  const chunks = value.queryChunks.filter((chunk) => !is(chunk, StringChunk) || chunk.value.join("").trim() !== "");
  if (chunks.length === 3 && is(chunks[0], SQLiteColumn) && is(chunks[1], StringChunk) && chunks[1].value.join("").trim() === "=" && is(chunks[2], SQLiteColumn)) {
    return true;
  }
  const meaningful = chunks.filter((chunk) => !is(chunk, StringChunk) || !/^[\s()]*$/.test(chunk.value.join("")));
  return meaningful.length > 0 && meaningful.length % 2 === 1 && meaningful.every((chunk, index) => index % 2 === 0
    ? isEqualityConjunction(chunk) : is(chunk, StringChunk) && chunk.value.join("").trim().toLowerCase() === "and");
}

function isColumnProjection(value: unknown): boolean {
  if (is(value, SQLiteColumn)) {
    return true;
  }
  if (is(value, SQL.Aliased)) {
    return isColumnProjection(value.sql);
  }
  if (!is(value, SQL)) {
    return false;
  }
  const chunks = value.queryChunks.filter((chunk) => !is(chunk, StringChunk) || chunk.value.join("").trim() !== "");
  return chunks.length === 1 && isColumnProjection(chunks[0]);
}
