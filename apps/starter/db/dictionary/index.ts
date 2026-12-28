
import { clientAdminDatabaseDictionaryMessages } from "@xsaas/app/generated/i18n/messages.ts";
/** @aiPurpose Build localized database descriptions from the authoritative schema and field metadata. */
import "server-only";

import { getTableColumns, getTableName, is } from "drizzle-orm";
import { getTableConfig, SQLiteBoolean, SQLiteTable, SQLiteTextJson, SQLiteTimestamp } from "drizzle-orm/sqlite-core";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";
import { cache } from "react";

import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { getMessages } from "@xsaas/i18n/translator.ts";
import type { DatabaseTableDescription } from "@xsaas/saas-server/modules/administration/database-inspector/index.ts";
import * as schema from "../schema";
import { dictionaryMetadata } from "./metadata";
import type { FieldDetails, TableMetadata } from "./types";

const getDatabaseDictionaryForLocale = cache(async (locale: Locale): Promise<DatabaseTableDescription[]> => {
  const t = await getMessages({ locale, module: clientAdminDatabaseDictionaryMessages });
  const keys = Object.keys(dictionaryMetadata) as Array<keyof typeof dictionaryMetadata>;

  return keys.map((key): DatabaseTableDescription => {
    const table = schema[key];
    if (!is(table, SQLiteTable)) {
      throw new Error(`Missing Drizzle table for dictionary metadata: ${key}`);
    }
    const config = getTableConfig(table);
    const metadata: TableMetadata = dictionaryMetadata[key];
    const primaryColumns = new Set(config.primaryKeys.flatMap((primaryKey) => primaryKey.columns));

    return {
      name: config.name,
      label: t.format(`tables.${key}.label`),
      description: t.format(`tables.${key}.description`),
      lifecycle: t.format(`tables.${key}.lifecycle`),
      source: metadata.source,
      columns: Object.entries(getTableColumns(table)).map(([columnKey, column]) => {
        const description = metadata.columns[columnKey];
        if (!description) {
          throw new Error(`Missing dictionary description for ${config.name}.${columnKey}`);
        }
        const detail = typeof description === "string" ? { message: description } : description;
        const primaryKey = column.primary || primaryColumns.has(column);
        const references = getForeignReferences({ column, foreignKeys: config.foreignKeys })
          ?? (detail.references ? t.logicalReference( { target: detail.references }) : undefined);
        const format = detail.format ?? getColumnFormat(column);

        return {
          name: column.name,
          label: column.name,
          description: t.format(`fields.${detail.message}`),
          dataType: column.getSQLType(),
          nullable: !column.notNull && !primaryKey,
          primaryKey,
          ...(format ? { format: t.format(`formats.${format}`) } : {}),
          ...(references ? { references } : {}),
        };
      }),
    };
  }).sort((left, right) => left.name.localeCompare(right.name));
});

export function getDatabaseDictionary({ locale }: { locale: Locale }) {
  return getDatabaseDictionaryForLocale(locale);
}

function getForeignReferences({ column, foreignKeys }: {
  column: SQLiteColumn;
  foreignKeys: ReturnType<typeof getTableConfig>["foreignKeys"];
}) {
  const references = foreignKeys.flatMap((foreignKey) => {
    const reference = foreignKey.reference();
    const index = reference.columns.indexOf(column);
    return index < 0 ? [] : [`${getTableName(reference.foreignTable)}.${reference.foreignColumns[index].name}`];
  });
  return references.length > 0 ? references.join(", ") : undefined;
}

/**
 * @aiPurpose Identify storage formats without parsing translated display text.
 * @aiUsage Dictionary readers apply an explicit metadata format before this inferred fallback.
 */
export function getColumnFormat(column: SQLiteColumn): FieldDetails["format"] {
  if (is(column, SQLiteTimestamp)) {
    return column.mode === "timestamp" ? "unixSeconds" : "unixMilliseconds";
  }
  if (is(column, SQLiteBoolean)) {
    return "boolean";
  }
  if (is(column, SQLiteTextJson)) {
    return "json";
  }
  return undefined;
}
