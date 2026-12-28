/** @aiPurpose Install only native caller-visible Team reads with current live identity. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createTeamCallerReader } from "@xsaas/saas-server/modules/teams/caller.ts";
import { createTeamRepo } from "@xsaas/saas-server/modules/teams/repository/index.ts";
import { requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { isTeamInAudience } from "@xsaas/saas-server/runtime/operation/principal.ts";

export function createApplicationTeamCallerReader({ db = getDB() }: { db?: ReturnType<typeof getDB> } = {}) {
  return createTeamCallerReader({ repo: createTeamRepo({ db }), access: { requireVerifiedEmail, isTeamInAudience }, now: () => new Date() });
}
