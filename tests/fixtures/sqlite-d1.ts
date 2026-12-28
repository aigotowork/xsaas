/** @aiPurpose Execute native D1-shaped service SQL in SQLite for focused Node tests, without claiming Cloudflare adapter acceptance. */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { getTableConfig, type SQLiteTable } from "drizzle-orm/sqlite-core";

/** @aiPurpose Supply real SQL, indexes and atomic batches to a unit service fixture. @aiUsage Pass native tables and close sqlite after each test; this adapter deliberately excludes network and Cloudflare runtime behavior. */
export function createSqliteD1({ tables }: { tables: SQLiteTable[] }) {
  const sqlite = new DatabaseSync(":memory:");
  initializeSqliteTables({ sqlite, tables });

  function prepare({ query, parameters = [] }: { query: string; parameters?: SQLInputValue[] }) {
    return {
      bind: (...values: SQLInputValue[]) => prepare({ query, parameters: values }),
      async all() {
        const results = sqlite.prepare(query).all(...parameters);
        return { success: true, results, meta: { changes: sqlite.prepare("SELECT changes() AS count").get()?.count ?? 0 } };
      },
      async first() {
        return sqlite.prepare(query).get(...parameters) ?? null;
      },
      async raw() {
        const statement = sqlite.prepare(query);
        statement.setReturnArrays(true);
        return statement.all(...parameters);
      },
      async run() {
        const result = sqlite.prepare(query).run(...parameters);
        return { success: true, results: [], meta: { changes: Number(result.changes) } };
      },
    };
  }

  const session = {
    prepare: (query: string) => prepare({ query }),
    async batch(statements: ReturnType<typeof prepare>[]) {
      sqlite.exec("BEGIN");
      try {
        const results = [];
        for (const statement of statements) {
          results.push(await statement.all());
        }
        sqlite.exec("COMMIT");
        return results;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  // The unit boundary implements the D1 methods used by the native Drizzle/ledger adapters.
  const database = { ...session, withSession: () => session } as unknown as D1Database;
  return { sqlite, database };
}

/** @aiPurpose Keep table and index creation consistent across native SQL fixtures. @aiUsage Initialize a fixture's own SQLite database from its selected production tables before constructing its adapter. */
export function initializeSqliteTables({ sqlite, tables }: { sqlite: DatabaseSync; tables: SQLiteTable[] }) {
  for (const table of tables) {
    const config = getTableConfig(table);
    sqlite.exec(`CREATE TABLE "${config.name}" (${config.columns.map((column) => `"${column.name}" ${column.getSQLType()}${column.primary ? " PRIMARY KEY" : ""}${column.notNull ? " NOT NULL" : ""}`).join(",")})`);
    for (const index of config.indexes) {
      const columns = index.config.columns.map((column) => {
        if (!("name" in column)) {
          throw new Error("sqlite_fixture_requires_plain_index_columns");
        }
        return `"${column.name}"`;
      });
      sqlite.exec(`CREATE ${index.config.unique ? "UNIQUE" : ""} INDEX "${index.config.name}" ON "${config.name}" (${columns.join(",")})`);
    }
  }
}
