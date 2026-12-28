/** @aiPurpose Assemble trusted staff workspace reads with the current primary-consistent D1 session. */
import "server-only";

import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createAdminTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { createAdminTeamReader, type AdminTeamReader } from "@xsaas/saas-server/modules/administration/teams/index.ts";
import { createApplicationTeamAdministration } from "./index";

/** @aiPurpose Supply the staff workspace reader to guarded entrypoints. @aiUsage Authorize staff first; create within the request or task, never in the isolate application graph. */
export function createApplicationAdminTeamReader(): AdminTeamReader {
  return createAdminTeamReader({
    repo: createAdminTeamRepo({ db: getDB() }),
    roles: createApplicationTeamAdministration(),
    now: () => new Date(),
  });
}
