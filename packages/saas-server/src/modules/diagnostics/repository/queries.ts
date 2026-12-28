/// <reference types="vite/client" />
/** @aiPurpose Discover each Repo's declared inspection queries without central bindings. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { DatabaseExecutionClock } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import type { DatabaseInspectionQuery } from "@xsaas/saas-server/modules/administration/database-inspector/contracts.ts";
import type { StoredDatabaseQuery } from "@xsaas/saas-server/runtime/storage/index.ts";

const modules = import.meta.glob<StoredDatabaseQuery[]>("../../*/repository/inspection.ts", { eager: true, import: "databaseQueries" });

/** @aiPurpose Collect each domain's declared inspection reads without central operation bindings. @aiUsage The resource supplier is invoked only by a validated read. */
export function bindStoredDatabaseQueries(input: { getDatabase(): ReturnType<typeof getDB>; clock: DatabaseExecutionClock }): DatabaseInspectionQuery[] {
  return Object.entries(modules).flatMap(([path, definitions]) => definitions.map((definition) => definition.bind({ ...input,
    source: `packages/saas-server/src/modules/${path.replace(/^\.\.\/\.\.\//, "")}` })));
}
