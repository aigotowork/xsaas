/** @aiPurpose Exercise the packaged SQLite adapter against real D1, including metadata and atomic edits. */
/// <reference types="@cloudflare/vitest-plugin/types" />

import { env } from "cloudflare:workers";
import { beforeAll, expect, test } from "vitest";
import { createStudioBFFClient } from "@prisma/studio-core/data/bff";
import { createSQLiteAdapter, getTablesQuery } from "@prisma/studio-core/data/sqlite-core";

import { createDatabaseStudio, createD1DatabaseStudioExecutor } from "@xsaas/saas-server/modules/administration/database-studio/index.ts";
import { databaseStudioRequestSchema } from "@xsaas/saas-server/modules/diagnostics/schemas/database-studio.schema.ts";

beforeAll(async () => {
  await env.D1_DB.prepare("CREATE TABLE studio_fixture (key TEXT PRIMARY KEY, value TEXT)").run();
});

test("the published SQLite metadata query discovers real D1 columns", async () => {
  const query = getTablesQuery();
  const input = databaseStudioRequestSchema.parse({ procedure: "query", query });
  const { rows } = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute(input);
  expect(rows).toEqual(expect.arrayContaining([
    expect.objectContaining({
      name: "studio_fixture",
      columns: expect.arrayContaining([expect.objectContaining({ name: "key", pk: 1 })]),
    }),
  ]));
});

test("parameterized edits return their values and one batch saves multiple rows", async () => {
  const inserted = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "query",
    query: { sql: "INSERT INTO studio_fixture (key, value) VALUES (?, ?) RETURNING *", parameters: ["first", "O'Reilly"] },
  });
  expect(inserted.rows).toEqual([{ key: "first", value: "O'Reilly" }]);
  expect(inserted.rowsWritten).toBeGreaterThan(0);

  const updated = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "transaction",
    queries: [
      { sql: "UPDATE studio_fixture SET value = ? WHERE key = ? RETURNING *", parameters: ["edited", "first"] },
      { sql: "INSERT INTO studio_fixture (key, value) VALUES (?, ?) RETURNING *", parameters: ["second", "saved"] },
    ],
  });
  expect(updated.rows).toEqual([[{ key: "first", value: "edited" }], [{ key: "second", value: "saved" }]]);
});

test("the packaged adapter discovers D1 and generates working insert and update queries", async () => {
  const executor = createStudioBFFClient({
    url: "https://studio.example/query",
    fetch: async (_url, init) => {
      const input = databaseStudioRequestSchema.parse(JSON.parse(String(init?.body)) as unknown);
      const result = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute(input);
      return Response.json([null, result.rows]);
    },
  });
  const adapter = createSQLiteAdapter({ executor });
  const [error, metadata] = await adapter.introspect({});
  expect(error).toBeNull();
  if (!metadata) {
    throw new Error("Expected the packaged adapter to discover D1 tables.");
  }
  const table = metadata.schemas.main.tables.studio_fixture;
  const row = { key: "vendor", value: "before" };
  const [insertError] = await adapter.insert({ table, rows: [row] }, {});
  expect(insertError).toBeNull();
  const [updateError] = await adapter.update({ table, row, changes: { value: "after" } }, {});
  expect(updateError).toBeNull();
  expect(await env.D1_DB.prepare("SELECT value FROM studio_fixture WHERE key = ?").bind("vendor").first("value")).toBe("after");
});

test("D1 rolls back all staged edits when a later statement fails", async () => {
  await expect(createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "transaction",
    queries: [
      { sql: "INSERT INTO studio_fixture (key, value) VALUES (?, ?)", parameters: ["rollback", "first"] },
      { sql: "INSERT INTO studio_fixture (key, value) VALUES (?, ?)", parameters: ["rollback", "duplicate"] },
    ],
  })).rejects.toThrow();
  const result = await env.D1_DB.prepare("SELECT * FROM studio_fixture WHERE key = ?").bind("rollback").all();
  expect(result.results).toEqual([]);
});

test("literal separators remain data and malformed JSON does not fail a committed edit", async () => {
  const result = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "query",
    query: {
      sql: "INSERT INTO studio_fixture (key, value) VALUES ('literal', 'O''Reilly; -- example') RETURNING *; /* done */",
      parameters: [],
      transformations: { value: "json-parse" },
    },
  });
  expect(result.rows).toEqual([{ key: "literal", value: "O'Reilly; -- example" }]);
});

test.each([
  "DROP TABLE studio_fixture",
  "/* admin */ ALTER TABLE studio_fixture ADD COLUMN secret TEXT",
  "-- comment\nPRAGMA writable_schema = ON",
  "ATTACH DATABASE ':memory:' AS other",
])("schema-changing SQL is refused before execution: %s", async (sql) => {
  await expect(createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({ procedure: "query", query: { sql, parameters: [] } })).rejects.toThrow("migrations");
});

test("a second statement cannot bypass the data-query boundary", async () => {
  await expect(createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "query",
    query: { sql: "SELECT 1; DROP TABLE studio_fixture", parameters: [] },
  })).rejects.toThrow();
  expect(await env.D1_DB.prepare("SELECT name FROM sqlite_schema WHERE name = 'studio_fixture'").first()).toBeTruthy();
});

test("SQLite EXPLAIN and common-table expressions work without executing writes", async () => {
  const result = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "query",
    query: { sql: "/* query */ WITH example AS (SELECT ? AS value) SELECT value FROM example", parameters: [true] },
  });
  expect(result.rows).toEqual([{ value: 1 }]);
  const explained = await createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: env.D1_DB }) }).execute({
    procedure: "query",
    query: { sql: "EXPLAIN DELETE FROM studio_fixture", parameters: [] },
  });
  expect(explained.rows.length).toBeGreaterThan(0);
  expect(explained.rowsWritten).toBe(0);
});
