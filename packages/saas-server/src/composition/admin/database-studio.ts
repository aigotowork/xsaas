/** @aiPurpose Assemble browser data-query execution using the request D1 session. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createDatabaseStudio, createD1DatabaseStudioExecutor, type DatabaseStudio } from "@xsaas/saas-server/modules/administration/database-studio/index.ts";

/** @aiPurpose Supply concrete atomic SQL execution to Studio. @aiUsage Call within the guarded browser request. */
export function createApplicationDatabaseStudio(): DatabaseStudio {
  return createDatabaseStudio({ executor: createD1DatabaseStudioExecutor({ database: getDB().$client }) });
}
