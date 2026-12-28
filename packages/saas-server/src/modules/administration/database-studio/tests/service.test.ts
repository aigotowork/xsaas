/** @aiPurpose Preserve data-only SQL admission and one atomic execution through injected executors. */
import { getTablesQuery } from "@prisma/studio-core/data/sqlite-core";
import { expect, test, vi } from "vitest";
import { databaseStudioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-studio.schema.ts";
import { createDatabaseStudio, type DatabaseStudioExecutor } from "../index";

vi.mock("server-only", () => ({}));

test.each(["DROP TABLE fixture", "PRAGMA writable_schema=ON", "SELECT 1; DELETE FROM fixture", "/* comment */ ATTACH DATABASE ':memory:' AS other"])("refuses unsupported SQL before executor: %s", async (sql) => {
  const execute = vi.fn<DatabaseStudioExecutor["execute"]>();
  await expect(createDatabaseStudio({ executor: { execute } }).execute({ procedure: "query", query: { sql, parameters: [] } })).rejects.toThrow("migrations");
  expect(execute).not.toHaveBeenCalled();
});

test("the complete transaction is admitted before a single atomic executor call", async () => {
  const execute = vi.fn<DatabaseStudioExecutor["execute"]>().mockResolvedValue([
    { rows: [{ value: '{"active":true}' }], rowsRead: 1, rowsWritten: 2 },
    { rows: [{ value: "malformed" }], rowsRead: 3, rowsWritten: 4 },
  ]);
  const service = createDatabaseStudio({ executor: { execute } });
  const result = await service.execute({ procedure: "transaction", queries: [
    { sql: "UPDATE fixture SET value=? RETURNING value", parameters: [true], transformations: { value: "json-parse" } },
    { sql: "INSERT INTO fixture(value) VALUES ('semi; --literal') RETURNING value; /* complete */", parameters: [], transformations: { value: "json-parse" } },
  ] });
  expect(execute).toHaveBeenCalledTimes(1);
  expect(execute.mock.calls[0][0]).toMatchObject({ atomic: true, statements: [{ parameters: [1] }, { parameters: [] }] });
  expect(result).toEqual({ rows: [[{ value: { active: true } }], [{ value: "malformed" }]], rowsRead: 4, rowsWritten: 6 });
  execute.mockClear();
  await expect(service.execute({ procedure: "transaction", queries: [{ sql: "DELETE FROM fixture", parameters: [] }, { sql: "DROP TABLE fixture", parameters: [] }] })).rejects.toThrow("migrations");
  expect(execute).not.toHaveBeenCalled();
});

test("vendor metadata excludes protected D1 tables and executor failures are never retried", async () => {
  const execute = vi.fn<DatabaseStudioExecutor["execute"]>().mockResolvedValue([{ rows: [], rowsRead: 1, rowsWritten: 0 }]);
  const service = createDatabaseStudio({ executor: { execute } });
  await service.execute(databaseStudioRequestSchema.parse({ procedure: "query", query: getTablesQuery() }));
  expect(execute.mock.calls[0][0]).toMatchObject({ atomic: false, statements: [{ sql: expect.stringContaining("not glob '_cf_*'") }] });
  const uncertain = new Error("lost write response");
  execute.mockRejectedValueOnce(uncertain);
  await expect(service.execute({ procedure: "query", query: { sql: "INSERT INTO fixture VALUES (?)", parameters: ["original"] } })).rejects.toBe(uncertain);
  expect(execute).toHaveBeenCalledTimes(2);
});
