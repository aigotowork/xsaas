/** @aiPurpose Bind discovered query reads and plan diagnostics to one lazy D1 session. */
import "server-only";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { DatabaseExecutionClock } from "@xsaas/saas-server/modules/administration/database-inspector/model.ts";
import type { DatabaseInspectorRepo } from "./contracts";
import { bindStoredDatabaseQueries } from "./queries";
import { collectDatabasePlans } from "./plans";

/** @aiPurpose Preserve one request session without acquiring it during query discovery. @aiUsage A validated target and its diagnostics share the supplied database. */
export function createDatabaseInspectorRepo({ database, clock }: { database: ReturnType<typeof getDB> | (() => ReturnType<typeof getDB>); clock: DatabaseExecutionClock }): DatabaseInspectorRepo {
  const supply = typeof database === "function" ? database : () => database;
  let session: ReturnType<typeof getDB> | undefined;
  const getDatabase = () => session ??= supply();
  return { queries: bindStoredDatabaseQueries({ getDatabase, clock }),
    collect: (input) => collectDatabasePlans({ ...input, database: getDatabase().$client, clock }),
  };
}
