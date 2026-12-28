/** @aiPurpose Execute Studio SQL through the original request D1 session. */
import "server-only";
import type { DatabaseStudioExecutor } from "./contracts";

/** @aiPurpose Adapt D1 prepared execution and atomic batches. @aiUsage Supply a request session; never split a transaction into separate writes. */
export function createD1DatabaseStudioExecutor({ database }: { database: Pick<D1DatabaseSession, "prepare" | "batch"> }): DatabaseStudioExecutor {
  return {
    async execute({ statements, atomic }) {
      const prepared = statements.map(({ sql, parameters }) => database.prepare(sql).bind(...parameters));
      const results = atomic ? await database.batch<Record<string, unknown>>(prepared) : [await prepared[0].all<Record<string, unknown>>()];
      return results.map((result) => ({ rows: result.results, rowsRead: result.meta.rows_read, rowsWritten: result.meta.rows_written }));
    },
  };
}
