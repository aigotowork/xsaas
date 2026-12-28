/** @aiPurpose Compose trusted personal provisioning independently of browser authorization. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createPersonalWorkspaceRepo } from "@xsaas/saas-server/modules/workspaces/repository/index.ts";
import { createPersonalWorkspaceService, type PersonalWorkspaceService } from "@xsaas/saas-server/modules/workspaces/index.ts";
import { createHexId, createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";

/** @aiPurpose Bind personal provisioning to primary D1 and trusted time/entropy. @aiUsage Session hydration and onboarding only, never API-key admission; construction performs no writes. */
export function createApplicationPersonalWorkspaceService({ db = getDB(), now = () => new Date() }: { db?: ReturnType<typeof getDB>; now?: () => Date } = {}): PersonalWorkspaceService {
  return createPersonalWorkspaceService({ repo: createPersonalWorkspaceRepo({ db }), now,
    randomId: createRandomId, randomHex: createHexId });
}
