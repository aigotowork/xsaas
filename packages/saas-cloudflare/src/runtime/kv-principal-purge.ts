/** @aiPurpose Invalidate both bearer snapshot kinds using an explicitly supplied API-key authority. */
import "server-only";

import type { ApiKeyAuthorityRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { purgeUserApiKeyCache } from "@xsaas/saas-cloudflare/runtime/kv-api-key.ts";
import { purgeUserGrantCache } from "@xsaas/saas-cloudflare/runtime/kv-oauth-grant.ts";

// Its own module because both credential modules already import `kv-principal-cache.ts`; putting
// this coordinator there would import them back and close a cycle.

// The single user-level purge entry point, called from the session refresh: every bearer credential
// caches the same identity a session does, so refreshing sessions without dropping these snapshots
// leaves API-key and OAuth callers reading stale data for the rest of the cache TTL.
export async function purgeUserPrincipalCaches({ userId, apiKeys }: { userId: string; apiKeys: ApiKeyAuthorityRepo }): Promise<void> {
  await Promise.all([
    purgeUserApiKeyCache({ userId, repo: apiKeys }),
    purgeUserGrantCache(userId),
  ]);
}
