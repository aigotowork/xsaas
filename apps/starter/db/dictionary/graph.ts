/** @aiPurpose Derive a serializable schema graph while preserving constraint and logical-reference evidence. */
import "server-only";

import { getColumnTable, getTableColumns, getTableName, is, type AnyRelations } from "drizzle-orm";
import { getTableConfig, SQLiteColumn, SQLiteTable } from "drizzle-orm/sqlite-core";
import { cache } from "react";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { DatabaseTableDescription, DatabaseSchemaEntity, DatabaseSchemaGraph, DatabaseSchemaRelation } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import { getDatabaseRelationId } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";

import * as schema from "../schema";
import { getColumnFormat, getDatabaseDictionary } from "./index";
import { dictionaryMetadata } from "./metadata";
import type { TableMetadata } from "./types";

const getDatabaseSchemaGraphForLocale = cache(async (locale: Locale): Promise<DatabaseSchemaGraph> => {
  const tables = Object.entries(dictionaryMetadata).map(([key, metadata]) => {
    const table = schema[key as keyof typeof dictionaryMetadata];
    if (!is(table, SQLiteTable)) {
      throw new Error(`Missing Drizzle table for schema graph: ${key}`);
    }
    return { table, metadata };
  });

  return buildDatabaseSchemaGraph({ tables, dictionary: await getDatabaseDictionary({ locale }), relations: schema.relations });
});

/**
 * @aiPurpose Read the code-defined structure and localized field meanings without querying business records.
 * @aiUsage Await once per locale; relation IDs use physical endpoints and complete, aligned column pairs.
 */
export function getDatabaseSchemaGraph({ locale }: { locale: Locale }): Promise<DatabaseSchemaGraph> {
  return getDatabaseSchemaGraphForLocale(locale);
}

/**
 * @aiPurpose Normalize real Drizzle constraints and logical declarations independently of locale or I/O.
 * @aiUsage Supply matching table metadata and dictionary descriptions; partial unique keys never prove global uniqueness.
 */
export function buildDatabaseSchemaGraph({ tables, dictionary, relations }: GraphInput): DatabaseSchemaGraph {
  const descriptions = new Map(dictionary.map((table) => [table.name, table]));
  const entities = tables.map(({ table, metadata }): DatabaseSchemaEntity => {
    const config = getTableConfig(table);
    const description = descriptions.get(config.name);
    if (!description) {
      throw new Error(`Missing dictionary table for schema graph: ${config.name}`);
    }
    const describedColumns = new Map(description.columns.map((column) => [column.name, column]));
    const columns = Object.entries(getTableColumns(table)).map(([key, column]) => {
      const described = describedColumns.get(column.name);
      const detail = metadata.columns[key];
      if (!described || !detail) {
        throw new Error(`Missing dictionary column for schema graph: ${config.name}.${column.name}`);
      }
      const formatId = (typeof detail === "string" ? undefined : detail.format) ?? getColumnFormat(column);
      return { ...described, ...(formatId ? { formatId } : {}) };
    });
    return { ...description, id: config.name, columns, keys: getEntityKeys(config) };
  }).sort((left, right) => left.id.localeCompare(right.id));
  const entityById = new Map(entities.map((entity) => [entity.id, entity]));
  const candidates = [
    ...getForeignKeyCandidates(tables),
    ...getDictionaryCandidates(tables),
    ...getOrmCandidates(relations),
  ].sort((left, right) => left.priority - right.priority || left.id.localeCompare(right.id) || left.role.localeCompare(right.role));
  const grouped = new Map<string, RelationCandidate[]>();
  for (const candidate of candidates) {
    const reverseId = createCandidate({
      ...candidate,
      fromEntityId: candidate.toEntityId, fromColumns: candidate.toColumns,
      toEntityId: candidate.fromEntityId, toColumns: candidate.fromColumns,
    }).id;
    const key = candidate.id < reverseId ? candidate.id : reverseId;
    const group = grouped.get(key);
    if (group) {
      group.push(candidate);
    } else {
      grouped.set(key, [candidate]);
    }
  }

  const graphRelations = [...grouped.values()].map((group): DatabaseSchemaRelation => {
    const first = group[0];
    const from = entityById.get(first.fromEntityId);
    const to = entityById.get(first.toEntityId);
    if (!from || !to) {
      throw new Error(`Missing schema graph relation endpoint: ${first.id}`);
    }
    for (const [entity, columns] of [[from, first.fromColumns], [to, first.toColumns]] as const) {
      if (columns.some((name) => !entity.columns.some((column) => column.name === name))) {
        throw new Error(`Missing schema graph relation column: ${first.id}`);
      }
    }
    const evidence = (["foreign-key", "orm", "dictionary"] as const).filter((source) => group.some((candidate) => candidate.evidence === source));
    const role = group.find((candidate) => candidate.evidence === "orm" && candidate.id === first.id)?.role ?? first.role;
    const nullable = first.fromColumns.some((name) => from.columns.some((column) => column.name === name && column.nullable));
    return {
      id: first.id, role,
      fromEntityId: first.fromEntityId, fromColumns: first.fromColumns,
      toEntityId: first.toEntityId, toColumns: first.toColumns,
      toPerFrom: {
        min: nullable ? 0 : evidence.includes("foreign-key") ? 1 : "unknown",
        max: hasUniqueKey({ entity: to, columns: first.toColumns }) ? 1 : "many",
      },
      fromPerTo: { min: 0, max: hasUniqueKey({ entity: from, columns: first.fromColumns }) ? 1 : "many" },
      evidence,
    };
  }).sort((left, right) => left.id.localeCompare(right.id));

  return { entities, relations: graphRelations };
}

function getEntityKeys(config: ReturnType<typeof getTableConfig>): DatabaseSchemaEntity["keys"] {
  const keys: DatabaseSchemaEntity["keys"] = config.primaryKeys.map((key) => ({
    name: key.getName(), kind: "primary", columns: key.columns.map((column) => column.name), conditional: false,
  }));
  const inlinePrimary = config.columns.filter((column) => column.primary).map((column) => column.name);
  if (inlinePrimary.length > 0) {
    keys.push({ name: `${config.name}_${inlinePrimary.join("_")}_pk`, kind: "primary", columns: inlinePrimary, conditional: false });
  }
  for (const column of config.columns) {
    if (column.isUnique) {
      keys.push({ name: column.uniqueName ?? `${config.name}_${column.name}_unique`, kind: "unique", columns: [column.name], conditional: false });
    }
  }
  for (const key of config.uniqueConstraints) {
    keys.push({ name: key.getName(), kind: "unique", columns: key.columns.map((column) => column.name), conditional: false });
  }
  for (const index of config.indexes) {
    const columns = index.config.columns.filter((column) => is(column, SQLiteColumn));
    // A projected subset of an expression index would falsely assert column uniqueness.
    if (index.config.unique && columns.length === index.config.columns.length) {
      keys.push({ name: index.config.name, kind: "unique", columns: columns.map((column) => column.name), conditional: index.config.where !== undefined });
    }
  }
  return keys.sort((left, right) => left.name.localeCompare(right.name));
}

function getForeignKeyCandidates(tables: GraphInput["tables"]): RelationCandidate[] {
  return tables.flatMap(({ table }) => getTableConfig(table).foreignKeys.map((foreignKey) => {
    const reference = foreignKey.reference();
    return createCandidate({
      fromEntityId: getTableName(table), fromColumns: reference.columns.map((column) => column.name),
      toEntityId: getTableName(reference.foreignTable), toColumns: reference.foreignColumns.map((column) => column.name),
      role: reference.columns.map((column) => column.name).join("+"), evidence: "foreign-key", priority: 0,
    });
  }));
}

function getDictionaryCandidates(tables: GraphInput["tables"]): RelationCandidate[] {
  return tables.flatMap(({ table, metadata }) => Object.entries(getTableColumns(table)).flatMap(([key, column]) => {
    const detail = metadata.columns[key];
    if (typeof detail !== "object" || !detail.references) {
      return [];
    }
    const [toEntityId, toColumn, extra] = detail.references.split(".");
    if (!toEntityId || !toColumn || extra !== undefined) {
      throw new Error(`Invalid dictionary reference: ${detail.references}`);
    }
    return [createCandidate({
      fromEntityId: getTableName(table), fromColumns: [column.name],
      toEntityId, toColumns: [toColumn], role: column.name, evidence: "dictionary", priority: 1,
    })];
  }));
}

function getOrmCandidates(relations: AnyRelations): RelationCandidate[] {
  return Object.values(relations).flatMap((config) => Object.entries(config.relations).flatMap(([role, relation]) => {
    const from = relation.sourceColumns.filter((column) => is(column, SQLiteColumn));
    const to = relation.targetColumns.filter((column) => is(column, SQLiteColumn));
    // Filtered and junction relations cannot be faithfully represented by one equality edge.
    if (relation.where || relation.throughTable || from.length === 0 || from.length !== to.length
      || from.length !== relation.sourceColumns.length || to.length !== relation.targetColumns.length) {
      return [];
    }
    return [createCandidate({
      fromEntityId: getTableName(getColumnTable(from[0])), fromColumns: from.map((column) => column.name),
      toEntityId: getTableName(getColumnTable(to[0])), toColumns: to.map((column) => column.name),
      role, evidence: "orm", priority: relation.relationType === "one" ? 2 : 3,
    })];
  }));
}

function createCandidate(candidate: Omit<RelationCandidate, "id">): RelationCandidate {
  const pairs = candidate.fromColumns.map((from, index) => ({ from, to: candidate.toColumns[index] }))
    .sort((left, right) => left.from.localeCompare(right.from) || left.to.localeCompare(right.to));
  const endpoints = { ...candidate, fromColumns: pairs.map((pair) => pair.from), toColumns: pairs.map((pair) => pair.to) };
  return { ...endpoints, id: getDatabaseRelationId(endpoints) };
}

function hasUniqueKey({ entity, columns }: { entity: DatabaseSchemaEntity; columns: string[] }): boolean {
  return entity.keys.some((key) => !key.conditional && key.columns.length > 0 && key.columns.every((column) => columns.includes(column)));
}

interface GraphInput {
  tables: { table: SQLiteTable; metadata: TableMetadata }[];
  dictionary: DatabaseTableDescription[];
  relations: AnyRelations;
}

interface RelationEndpoints {
  fromEntityId: string;
  fromColumns: string[];
  toEntityId: string;
  toColumns: string[];
}

interface RelationCandidate extends RelationEndpoints {
  id: string;
  role: string;
  evidence: DatabaseSchemaRelation["evidence"][number];
  priority: number;
}
