/** @aiPurpose Select primary credential authority and usage writes for each bearer invocation. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createApiKeyAuthorityRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
import { readApiKeyPrincipal as resolve, refreshApiKeyPrincipal as revalidate, LAST_USED_UPDATE_INTERVAL_MS } from "@xsaas/saas-cloudflare/runtime/kv-api-key.ts";
import type { SessionIdentityReader } from "@xsaas/saas-server/modules/identity/sessions/identity.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { createBackgroundTouch } from "@xsaas/saas-server/runtime/utils/async/throttled-background-touch.ts";

const usage = createBackgroundTouch({ intervalMs: LAST_USED_UPDATE_INTERVAL_MS,
  write: ({ id, now }) => createApiKeyAuthorityRepo({ db: getDB() }).touch({ keyId: id, now }),
});

export function getApiKeyPrincipal(input: { secret: string; identity: Pick<SessionIdentityReader, "getUserFromDB"> }): Promise<ApiPrincipal | null> {
  return resolve({ ...input, repo: createApiKeyAuthorityRepo({ db: getDB() }), touch: (keyId) => usage.touch(keyId) });
}
export function revalidateApiKeyPrincipal(input: { principal: ApiPrincipal; identity: Pick<SessionIdentityReader, "getUserFromDB"> }): Promise<ApiPrincipal | null> {
  return revalidate({ ...input, repo: createApiKeyAuthorityRepo({ db: getDB() }), touch: (keyId) => usage.touch(keyId) });
}
export function resetApiKeyUsageThrottleForTests(): void {
  usage.resetForTests();
}
