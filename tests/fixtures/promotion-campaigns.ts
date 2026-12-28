/** @aiPurpose Isolate campaign/code persistence tests while executing production Drizzle and admission SQL. */
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { drizzle } from "drizzle-orm/d1";
import { relations } from "@xsaas/app/db/schema.ts";
import { promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionRewardTable, promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable, promotionDiscountResourceTable } from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import type { CampaignTerms, PromotionResult } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { initializeSqliteTables } from "./sqlite-d1";

/** @aiPurpose Supply only the D1 methods exercised by these SQL tests. @aiUsage Close sqlite after each test; beforeBatchOnce introduces an intervening committed writer, not real D1 concurrency. */
export function createTestDatabase() {
  const sqlite = new DatabaseSync(":memory:");
  const writes = new WeakMap<D1PreparedStatement, () => D1Result<never>>();
  let beforeBatch: (() => void) | undefined;
  initializeSqliteTables({ sqlite, tables: [promotionCampaignTable, promotionCampaignRevisionTable, promotionClaimTable, promotionRewardTable,
    promotionEnrollmentTable, promotionCodeTable, promotionCodeBatchTable, promotionCheckoutAdmissionTable, promotionDiscountResourceTable] });

  function prepare(query: string): D1PreparedStatement {
    let bindings: SQLInputValue[] = [];
    async function raw<T = unknown[]>(options: { columnNames: true }): Promise<[string[], ...T[]]>;
    async function raw<T = unknown[]>(options?: { columnNames?: false }): Promise<T[]>;
    async function raw<T = unknown[]>(options?: { columnNames?: boolean }): Promise<T[] | [string[], ...T[]]> {
      const source = sqlite.prepare(query);
      source.setReturnArrays(true);
      const rows = source.all(...bindings) as T[];
      return options?.columnNames ? [source.columns().map((column) => column.name), ...rows] : rows;
    }
    function execute(): D1Result<never> {
      return databaseResult({ results: [], changes: Number(sqlite.prepare(query).run(...bindings).changes) });
    }
    const statement: D1PreparedStatement = {
      bind(...values) {
        bindings = values.map(sqliteBinding);
        return statement;
      },
      async first<T>(columnName?: string) {
        const row = sqlite.prepare(query).get(...bindings);
        return row ? (columnName === undefined ? row : row[columnName]) as T : null;
      },
      async all<T>() {
        return databaseResult({ results: sqlite.prepare(query).all(...bindings) as T[] });
      },
      raw,
      async run() {
        return execute();
      },
    };
    writes.set(statement, execute);
    return statement;
  }

  const session: D1DatabaseSession = {
    prepare,
    async batch<T>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]> {
      const intervene = beforeBatch;
      beforeBatch = undefined;
      intervene?.();
      sqlite.exec("BEGIN");
      try {
        const result = statements.map((statement) => {
          const write = writes.get(statement);
          if (!write) {
            throw new Error("test_statement_from_another_database");
          }
          return write();
        });
        sqlite.exec("COMMIT");
        return result;
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
    getBookmark: () => null,
  };
  const database: D1Database = {
    prepare, batch: session.batch, withSession: () => session,
    async exec(query) {
      sqlite.exec(query);
      return { count: 0, duration: 0 };
    },
    async dump() {
      throw new Error("test_database_dump_unsupported");
    },
  };
  return {
    sqlite,
    database,
    db: drizzle(database.withSession("first-primary"), { relations }),
    beforeBatchOnce(callback: () => void) {
      beforeBatch = callback;
    },
  };
}

function sqliteBinding(value: unknown): SQLInputValue {
  if (value === null || typeof value === "string" || typeof value === "number") {
    return value;
  }
  if (ArrayBuffer.isView(value)) {
    return new Uint8Array(value.buffer, value.byteOffset, value.byteLength);
  }
  if (value instanceof ArrayBuffer) {
    return new Uint8Array(value);
  }
  throw new Error("test_sqlite_binding_unsupported");
}

function databaseResult<T>({ results, changes = 0 }: { results: T[]; changes?: number }): D1Result<T> {
  return { success: true, results, meta: { changes, duration: 0, size_after: 0, rows_read: 0, rows_written: changes, last_row_id: 0, changed_db: changes > 0 } };
}

/** @aiPurpose Unwrap a successful domain result without silently skipping assertions on a refusal. @aiUsage Use only when the scenario requires acceptance. */
export function resultValue<T>(result: PromotionResult<T>): T {
  if (!result.ok) {
    throw new Error(`Unexpected refusal: ${result.error.code}`);
  }
  return result.value;
}

/** @aiPurpose Supply independent local terms without relying on optional reference catalog packages. @aiUsage Inject package validation in service tests; catalog validity has its own real-registry tests. */
export function campaignTerms(): CampaignTerms {
  return {
    name: "Channel package",
    startsAt: 1000,
    endsAt: 100_000,
    limits: { campaignClaims: 100, userClaims: 100, userPeriodClaims: 100, budgetUnits: 1000 },
    rules: [{ key: "redeem", kind: "redeem_package", conditions: { verifiedOnly: true, personalOnly: true },
      reward: { packageRef: { id: "test-package", revision: 1 }, quantity: 1, budgetUnits: 2, delaySeconds: 0 },
      combinesWithReferral: false }],
  };
}
