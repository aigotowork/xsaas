import { describe, expect, it, vi } from "vitest";
import { getTableColumns, is } from "drizzle-orm";
import { getTableConfig, SQLiteTable, SQLiteTimestamp } from "drizzle-orm/sqlite-core";

vi.mock("server-only", () => ({}));

import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import type { DatabaseTableDescription } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import * as schema from "../schema";
import { getDatabaseDictionary } from "./index";
import { dictionaryMetadata } from "./metadata";
import type { FieldDetails, TableMetadata } from "./types";

const schemaTables = Object.entries(schema).flatMap(([key, table]): Array<[string, SQLiteTable]> =>
  is(table, SQLiteTable) ? [[key, table]] : [],
);
const metadataByTable: Record<string, TableMetadata> = dictionaryMetadata;

describe("database dictionary", () => {
  it("describes every exported Drizzle business table and column exactly once", () => {
    expect(Object.keys(dictionaryMetadata).sort()).toEqual(schemaTables.map(([key]) => key).sort());

    for (const [key, table] of schemaTables) {
      expect(Object.keys(metadataByTable[key].columns).sort(), `${key} column descriptions`)
        .toEqual(Object.keys(getTableColumns(table)).sort());
      expect(metadataByTable[key].source, `${key} source`).not.toBe("");
    }
  });

  it.each(LOCALES)("provides complete table, field and format translations in %s", async (locale) => {
    const messages = (await loadCatalog(locale)).Client.Admin.DatabaseDictionary;
    expect(Object.keys(messages.tables).sort()).toEqual(Object.keys(dictionaryMetadata).sort());
    const fieldKeys = new Set<string>();

    for (const metadata of Object.values(metadataByTable)) {
      for (const value of Object.values(metadata.columns)) {
        const detail: FieldDetails = typeof value === "string" ? { message: value } : value;
        fieldKeys.add(detail.message);
        expect(messages.fields[detail.message], `${locale} fields.${detail.message}`).not.toBe("");
        if (detail.format) {
          expect(messages.formats[detail.format], `${locale} formats.${detail.format}`).not.toBe("");
        }
      }
    }
    expect(Object.keys(messages.fields).sort()).toEqual([...fieldKeys].sort());

    const tables = await getDatabaseDictionary({ locale });
    expect(tables).toHaveLength(schemaTables.length);
    for (const table of tables) {
      expect(table.label).not.toMatch(/^(Client\.|tables\.)/);
      expect(table.description).not.toMatch(/^(Client\.|tables\.)/);
      expect(table.lifecycle).not.toMatch(/^(Client\.|tables\.)/);
      for (const column of table.columns) {
        expect(column.description).not.toMatch(/^(Client\.|fields\.)/);
        expect(column.format ?? "").not.toMatch(/^(Client\.|formats\.)/);
        expect(column.references ?? "").not.toContain("logicalReference");
      }
    }
  });

  it("preserves schema constraints and all timestamp storage units", async () => {
    const tables = await getDatabaseDictionary({ locale: "en" });
    const messages = (await loadCatalog("en")).Client.Admin.DatabaseDictionary;

    for (const [, table] of schemaTables) {
      const config = getTableConfig(table);
      const described = findTable({ tables, name: config.name });
      const primaryColumns = new Set(config.primaryKeys.flatMap((key) => key.columns));
      for (const column of Object.values(getTableColumns(table))) {
        const description = described.columns.find((item) => item.name === column.name)!;
        const primaryKey = column.primary || primaryColumns.has(column);
        expect(description.primaryKey, `${config.name}.${column.name} primary key`).toBe(primaryKey);
        expect(description.nullable, `${config.name}.${column.name} nullability`).toBe(!column.notNull && !primaryKey);
        expect(description.dataType, `${config.name}.${column.name} SQL type`).toBe(column.getSQLType());
        if (is(column, SQLiteTimestamp)) {
          expect(description.format, `${config.name}.${column.name} timestamp unit`)
            .toBe(messages.formats[column.mode === "timestamp" ? "unixSeconds" : "unixMilliseconds"]);
        }
      }
    }

    const field = ({ table, column }: { table: string; column: string }) =>
      findTable({ tables, name: table }).columns.find((item) => item.name === column)!;
    expect(field({ table: "billing_receipt", column: "createdAt" }).format).toBe(messages.formats.unixMilliseconds);
    expect(field({ table: "feature_override", column: "updatedAt" }).format).toBe(messages.formats.iso);
    expect(field({ table: "email_request", column: "requestedAt" }).format).toBe(messages.formats.iso);
    expect(field({ table: "notification_receipt", column: "notificationId" }).references).toBe("notification.id");
    expect(field({ table: "team", column: "personalOwnerId" }).references).toContain("Logical reference to user.id");
    expect(field({ table: "feature_override", column: "overrideValue" }).description).toContain("inherit the deployment default");
    expect(field({ table: "email_message", column: "submission" }).description).toContain("Acceptance is not delivery");
  });

  it("documents scheduled jobs as pending Queue delivery rather than execution history", async () => {
    const tables = await getDatabaseDictionary({ locale: "en" });
    const table = findTable({ tables, name: "scheduled_job" });
    expect(table.description).toMatch(/waiting.*Queue/i);
    expect(table.description).toMatch(/not execution history/i);
    expect(table.lifecycle).toMatch(/dispatch deletes the D1 row before execution/i);
  });
});

function findTable({ tables, name }: { tables: DatabaseTableDescription[]; name: string }) {
  const table = tables.find((item) => item.name === name);
  expect(table).toBeDefined();
  return table!;
}
