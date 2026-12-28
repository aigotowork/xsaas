import "server-only";
import { oauthCoreOptions } from "@xsaas/saas-server/composition/identity/oauth-options.ts";
import { env } from "cloudflare:workers";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { OAUTH_AUTHORIZE_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { createOAuthService, type OAuthService } from "@xsaas/saas-server/modules/oauth/index.ts";
import { createCloudflareOAuthProvider, createOAuthProviderHelpers } from "@xsaas/saas-server/composition/identity/oauth-provider.ts";
import { createOAuthAppRepo } from "@xsaas/saas-server/modules/oauth/repository/index.ts";
import { requireVerifiedEmail } from "@xsaas/saas-server/composition/identity/current-session.ts";
import { deleteOAuthGrantCache } from "@xsaas/saas-cloudflare/runtime/kv-oauth-grant.ts";

/** Request/task composition only; no session, identity or service is captured globally. */
export function createApplicationOAuthService({ now = () => new Date() }: { now?: () => Date } = {}): OAuthService {
  return createOAuthService({
    provider: createCloudflareOAuthProvider({ helpers: createOAuthProviderHelpers({ bindings: env, options: oauthCoreOptions }) }),
    repo: createOAuthAppRepo({ db: getDB(), now }),
    access: { requireVerifiedUser: async () => (await requireVerifiedEmail()).userId },
    deleteGrantCache: deleteOAuthGrantCache,
    now,
    authorizeUrl: `${SITE_URL}${OAUTH_AUTHORIZE_PATH}`,
  });
}

