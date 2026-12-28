/** @aiPurpose Execute the embedded workbench protocol through D1 without exposing Cloudflare credentials. */
import "server-only";

import { getTablesQuery } from "@prisma/studio-core/data/sqlite-core";

import type { DatabaseStudio, DatabaseStudioExecutor } from "./contracts";
import type { DatabaseStudioRequest } from "@xsaas/saas-server/modules/diagnostics/schemas/database-studio.schema.ts";

const DATA_SQL_KEYWORDS = new Set(["SELECT", "WITH", "INSERT", "UPDATE", "DELETE", "REPLACE", "EXPLAIN"]);
const SQL_LITERALS_AND_COMMENTS = /'(?:''|[^'])*'|"(?:""|[^"])*"|`(?:``|[^`])*`|\[[^\]]*\]|--[^\r\n]*|\/\*[\s\S]*?\*\//g;
const STUDIO_INTROSPECTION_SQL = getTablesQuery().sql;

/** @aiPurpose Bind Studio admission and JSON decoding to an explicit executor. @aiUsage Call only after browser authorization; transactions use one atomic D1 batch. */
export function createDatabaseStudio({ executor }: { executor: DatabaseStudioExecutor }): DatabaseStudio {
  return { execute };

  async function execute(input: DatabaseStudioRequest) {
    const queries = input.procedure === "query" ? [input.query] : input.queries;
    const statements = queries.map((query) => {
      // D1 accepts multiple statements in prepare(); inspect separators outside SQLite literals/comments.
      const statement = query.sql.replace(SQL_LITERALS_AND_COMMENTS, (token) => token.startsWith("--") || token.startsWith("/*") ? " " : token).trim().replace(/;$/, "");
      const structure = statement.replace(SQL_LITERALS_AND_COMMENTS, "?");
      const keyword = /^([a-z]+)/i.exec(structure)?.[1]?.toUpperCase();
      if (!keyword || !DATA_SQL_KEYWORDS.has(keyword) || structure.includes(";")) {
        throw new Error("Use data queries here. Change the database schema through project migrations.");
      }

      // D1 rejects PRAGMA inspection of its protected _cf_* tables, which SQLite's catalog includes.
      const sql = query.sql === STUDIO_INTROSPECTION_SQL
        ? `${query.sql} and "tl"."name" not glob '_cf_*'`
        : statement;
      return { sql, parameters: query.parameters.map((value) => typeof value === "boolean" ? Number(value) : value) };
    });

    const results = await executor.execute({ statements, atomic: input.procedure === "transaction" });

    const rows = results.map((result, index) => result.rows.map((row) => {
      for (const column of Object.keys(queries[index].transformations ?? {})) {
        if (typeof row[column] === "string") {
          try {
            row[column] = JSON.parse(row[column]) as unknown;
          } catch {
            // Match the vendor executor: malformed JSON must not turn a committed edit into a failure.
          }
        }
      }
      return row;
    }));

    return {
      rows: input.procedure === "query" ? rows[0] : rows,
      rowsRead: results.reduce((total, result) => total + result.rowsRead, 0),
      rowsWritten: results.reduce((total, result) => total + result.rowsWritten, 0),
    };
  }
}
