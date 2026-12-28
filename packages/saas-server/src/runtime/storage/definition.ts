/** @aiPurpose Discover native query definitions and bind their execution to a lazy request session. */
import "server-only";
import { QueryBuilder } from "drizzle-orm/sqlite-core";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { DatabaseQueryInput } from "@xsaas/saas-server/modules/diagnostics/schemas/query-input.ts";
import type { DatabaseInspectionQuery } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { DatabaseExecutionClock } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import { describeRepositorySelect, type QueryRole } from "./graph";
import type { RepositorySelect } from "./select";
import { readObservedSelect } from "./execution";

export interface StoredDatabaseQuery {
  bind(input: { getDatabase(): ReturnType<typeof getDB>; clock: DatabaseExecutionClock; source: string }): DatabaseInspectionQuery;
}

/** @aiPurpose Bind one native query to its owning input schema and projection. @aiUsage Neither metadata construction nor parameter rejection acquires D1. */
export function defineStoredDatabaseQuery<TSchema extends z.ZodObject>({ input, build, preview, limit, roles, mapRow }: {
  input: DatabaseQueryInput<TSchema>;
  build(input: { database: Pick<QueryBuilder, "select">; parameters: z.output<TSchema>; now: Date; fetchLimit: number }): RepositorySelect;
  preview: z.output<TSchema>;
  limit(input: z.output<TSchema>): number;
  roles?: Record<string, QueryRole>;
  mapRow?(row: Record<string, import("@xsaas/saas-server/modules/administration/database-inspector/contracts.ts").DatabaseCell>): Record<string, import("@xsaas/saas-server/modules/administration/database-inspector/contracts.ts").DatabaseCell>;
}): StoredDatabaseQuery {
  return { bind({ getDatabase, clock, source }) {
    const describe = () => describeRepositorySelect({ select: build({ database: new QueryBuilder(), parameters: preview, now: new Date(0), fetchLimit: limit(preview) + 1 }), roles });
    return { id: input.id, source, instrumented: true, columns: describe().outputs.map((output) => output.key), describe,
      async read({ parameters, observation }) {
        const parsed = input.parameters.parse(parameters);
        const maximum = limit(parsed);
        const database = getDatabase();
        const select = build({ database, parameters: parsed, now: clock.now(), fetchLimit: maximum + 1 });
        const queryGraph = describeRepositorySelect({ select, roles });
        const result = await readObservedSelect({ database: database.$client, select, observation, clock, source,
          occurrenceIds: queryGraph.occurrences.map((item) => item.id), queryStepId: input.id });
        const rows = result.rows.slice(0, maximum);
        return { rows: mapRow ? rows.map(mapRow) : rows, truncated: result.rows.length > maximum,
          queries: [{ sql: result.sql, parameters: result.parameters }], queryGraph };
      },
    };
  } };
}
