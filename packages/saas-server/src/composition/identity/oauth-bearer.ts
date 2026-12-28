import "server-only";

import { principalFromBearerProps, type BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { getOAuthGrantPrincipal } from "@xsaas/saas-cloudflare/runtime/kv-oauth-grant.ts";
import { revalidateApiKeyPrincipal } from "@xsaas/saas-server/composition/identity/api-key-principal.ts";
import { createApplicationSessionIdentityReader } from "./session";

/** Select live API-key revalidation and grant generation/TTL resolution without retaining identity. */
export function createApplicationBearerPrincipalResolver(): BearerPrincipalResolver {
  return (props) => principalFromBearerProps({
    props,
    revalidateApiKeyPrincipal: (principal) => revalidateApiKeyPrincipal({
      principal,
      identity: createApplicationSessionIdentityReader(),
    }),
    getOAuthGrantPrincipal: (props) => getOAuthGrantPrincipal({
      props,
      createIdentity: createApplicationSessionIdentityReader,
    }),
  });
}
