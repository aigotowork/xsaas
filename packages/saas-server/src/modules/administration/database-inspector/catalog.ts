/** @aiPurpose Project discovered query inputs and capabilities into the localized administration catalog. */
import "server-only";
import { cache } from "react";
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import { translateMessage } from "@xsaas/i18n/translator.ts";
import { mapInBatches } from "@xsaas/saas-server/runtime/utils/async/map-in-batches.ts";
import { FEATURE_OVERRIDE_HISTORY_LIMIT } from "@xsaas/app/config/features/contracts.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { databaseQueryInputs, DATABASE_SCENARIO_DEFAULT_ROWS, DATABASE_SCENARIO_MAX_ROWS } from "@xsaas/saas-server/modules/diagnostics/schemas/database-scenario.schema.ts";
import type { DatabaseInspectionQuery, DatabaseScenario, DatabaseQueryParameter } from "./contracts";

/** @aiPurpose Enforce unique input/read coverage and derive every form from its validator. @aiUsage Construct from injected capabilities; metadata collection performs no database read. */
export function createDatabaseScenarioCatalog({ queries }: { queries: readonly DatabaseInspectionQuery[] }) {
  const byId = new Map(queries.map((query) => [query.id, query]));
  if (byId.size !== queries.length || queries.length !== databaseQueryInputs.length || databaseQueryInputs.some((input) => !byId.has(input.id))) {
    throw new Error("Every database query input must have exactly one inspection capability.");
  }
  const listForLocale = cache(async (locale: Locale): Promise<DatabaseScenario[]> => {
    const format = (key: string, params?: Record<string, string | number>) => translateMessage({ locale, key: `Client.Admin.DatabaseScenarios.${key}`, params });
    const limits = { historyLimit: FEATURE_OVERRIDE_HISTORY_LIMIT, maxRows: DATABASE_SCENARIO_MAX_ROWS, defaultRows: DATABASE_SCENARIO_DEFAULT_ROWS };
    return mapInBatches({ items: databaseQueryInputs, batchSize: 8, fn: async (input) => {
      const query = get({ id: input.id });
      const graph = query.describe();
      const [title, description, whenToUse, resultDescription, emptyDescription] = await Promise.all([
        format(`${input.id}.title`), format(`${input.id}.description`), format(`${input.id}.whenToUse`),
        format(`${input.id}.resultDescription`, limits), format(`${input.id}.emptyDescription`, limits),
      ]);
      return { id: input.id, title, description, whenToUse, resultDescription, emptyDescription, source: query.source,
        tables: [...new Set(graph.occurrences.map((occurrence) => occurrence.entityId))],
        parameters: await mapInBatches({ items: Object.entries(input.parameters.shape), batchSize: 8, fn: async ([name, field]): Promise<DatabaseQueryParameter> => {
          const metadata = field.meta();
          const json = z.toJSONSchema(field, { io: "input", unrepresentable: "any" });
          const values = [...new Set(enumValues(json).filter((value) => value !== ""))];
          const control = metadata?.control;
          const type = control === "number" || control === "datetime" ? control : values.length > 0 ? "select" : "text";
          const maximumLength = numericProperty({ schema: json, key: "maxLength" });
          const [label, parameterDescription] = await Promise.all([
            format(`parameters.${name}.label`), format(`parameters.${name}.description`, { ...limits,
              ...(typeof metadata?.maximum === "number" ? { maxRows: metadata.maximum } : {}),
              ...(typeof metadata?.defaultValue === "string" ? { defaultRows: Number(metadata.defaultValue) } : {}) }),
          ]);
          return { name, type, required: !field.isOptional(), label, description: parameterDescription,
            ...(values.length > 0 ? { options: values.map((value) => ({ value, label: value })) } : {}),
            ...(typeof metadata?.defaultValue === "string" ? { defaultValue: metadata.defaultValue } : {}),
            ...(typeof metadata?.minimum === "number" ? { minimum: metadata.minimum } : {}),
            ...(typeof metadata?.maximum === "number" ? { maximum: metadata.maximum } : {}),
            ...(maximumLength === undefined ? {} : { maxLength: maximumLength }),
          };
        } }),
      };
    } });
  });
  return { list: ({ locale }: { locale: Locale }) => listForLocale(locale), get };

  function get({ id }: { id: string }): DatabaseInspectionQuery {
    const query = byId.get(id);
    if (!query) {
      throw new Error("Unknown database query.");
    }
    return query;
  }
}

function enumValues(schema: unknown): string[] {
  if (!schema || typeof schema !== "object") {
    return [];
  }
  return Object.entries(schema).flatMap(([key, value]): string[] => {
    if (key === "enum" && Array.isArray(value)) {
      return value.filter((item): item is string => typeof item === "string");
    }
    if (key === "const" && typeof value === "string") {
      return [value];
    }
    return (key === "anyOf" || key === "oneOf") && Array.isArray(value) ? value.flatMap(enumValues) : [];
  });
}

function numericProperty({ schema, key }: { schema: unknown; key: string }): number | undefined {
  if (!schema || typeof schema !== "object") {
    return undefined;
  }
  const values = Object.entries(schema).flatMap(([name, value]): number[] => {
    if (name === key && typeof value === "number") {
      return [value];
    }
    return (name === "anyOf" || name === "oneOf") && Array.isArray(value)
      ? value.flatMap((item) => { const found = numericProperty({ schema: item, key }); return found === undefined ? [] : [found]; }) : [];
  });
  return values.length === 0 ? undefined : Math.max(...values);
}
