/** @aiPurpose Compose browser-only native identity administration for pages and generated Actions. */
import "server-only";
import { getConfiguredAuthProviders } from "@xsaas/app/config/auth-providers.ts";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createNativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/service.ts";
import { createNativeIdentityRepo } from "@xsaas/saas-server/modules/identity/repository/observability/index.ts";
import type { NativeIdentityAdministration } from "@xsaas/saas-server/modules/account/administration/native-identity/contracts.ts";
import { requireApplicationLiveBrowserAdmin } from "@xsaas/saas-server/composition/identity/index.ts";

/** @aiPurpose Bind fresh D1 and live browser authority without capturing request identity. @aiUsage Construct inside the authorized page/Action request. */
export function createApplicationNativeIdentityAdministration(): NativeIdentityAdministration {
  return createNativeIdentityAdministration({ repo: createNativeIdentityRepo({ db: getDB() }),
    requireLiveBrowserAdmin: requireApplicationLiveBrowserAdmin, readProviders: getConfiguredAuthProviders, now: () => new Date() });
}

/** @aiPurpose Supply the required domain context after generated Action admission. @aiUsage Register as admin-identity's createContext binding in browserContractDomains. */
export function createNativeIdentityActionContext(): { nativeIdentity: NativeIdentityAdministration } {
  return { nativeIdentity: createApplicationNativeIdentityAdministration() };
}
