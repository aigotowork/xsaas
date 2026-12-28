/** @aiPurpose Preserve native Drizzle projections and codecs for detached and observed selects. */
import "server-only";
import { sql, type GetColumnData } from "drizzle-orm";
import type { SQLiteColumn, SQLiteSelectConfig } from "drizzle-orm/sqlite-core";

export interface RepositorySelect {
  query: { toSQL(): { sql: string; params: unknown[] }; _: { config: SQLiteSelectConfig } };
  columns: Record<string, SQLiteColumn>;
}

/** @aiPurpose Alias selected columns without losing their native codecs. @aiUsage Use the same column object for the SQL projection, decoder and provenance. */
export function repositoryProjection<T extends Record<string, SQLiteColumn>>(columns: T) {
  return Object.fromEntries(Object.entries(columns).map(([key, column]) => [key, sql`${column}`.mapWith(column).as(key)]));
}

/** @aiPurpose Decode named result columns with their original Drizzle codecs. @aiUsage Only complete, explicitly aliased projections are accepted. */
export function decodeRepositoryRow<T extends Record<string, SQLiteColumn>>({ columns, row }: { columns: T; row: Record<string, unknown> }): { [K in keyof T]: GetColumnData<T[K]> } {
  const entries = Object.entries(columns).map(([key, column]) => {
    if (!Object.hasOwn(row, key)) {
      throw new Error("Database select is missing an explicit projected alias.");
    }
    return [key, row[key] === null ? null : column.mapFromDriverValue(row[key])];
  });
  // Every key and value above is produced by that exact column's decoder.
  return Object.fromEntries(entries) as { [K in keyof T]: GetColumnData<T[K]> };
}

/** @aiPurpose Execute a detached native select without changing its storage representation. @aiUsage A query executes once; callers retain their domain mapping and failure policy. */
export async function readRepositorySelect<T extends Record<string, SQLiteColumn>>({ database, select }: { database: Pick<D1DatabaseSession, "prepare">; select: Omit<RepositorySelect, "columns"> & { columns: T } }): Promise<{ [K in keyof T]: GetColumnData<T[K]> }[]> {
  const compiled = select.query.toSQL();
  const result = await database.prepare(compiled.sql).bind(...compiled.params).all<Record<string, unknown>>();
  return result.results.map((row) => decodeRepositoryRow({ columns: select.columns, row }));
}
