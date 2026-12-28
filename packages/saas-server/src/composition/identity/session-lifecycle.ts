/** @aiPurpose Bind account/team lifecycle writes to the installed bearer cache invalidation effects. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createSessionIdentityRepo, createSessionLifecycleRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";
import { createApiKeyAuthorityRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { createSessionLifecycle, type SessionLifecycle } from "@xsaas/saas-server/modules/identity/sessions/lifecycle.ts";
import { createSessionIdentityReader } from "@xsaas/saas-server/modules/identity/sessions/identity.ts";
import { purgeUserPrincipalCaches } from "@xsaas/saas-cloudflare/runtime/kv-principal-purge.ts";
import { createApplicationPersonalWorkspaceService } from "../teams/workspaces";

export function createApplicationSessionLifecycle(): SessionLifecycle {
  const db = getDB();
  return createSessionLifecycle({
    repo: createSessionLifecycleRepo({ db }),
    identity: createSessionIdentityReader({ repo: createSessionIdentityRepo({ db }), workspaces: createApplicationPersonalWorkspaceService({ db }) }),
    purgePrincipalCaches: (userId) => purgeUserPrincipalCaches({ userId, apiKeys: createApiKeyAuthorityRepo({ db }) }),
    now: () => new Date(),
  });
}
