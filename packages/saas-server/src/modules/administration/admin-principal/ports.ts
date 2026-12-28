/** @aiPurpose Isolate administrator role reads and authenticated request context. */
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { IdentityAuthorityRepo } from "@xsaas/saas-server/modules/identity/repository/index.ts";

/** @aiPurpose Supply identity collaborators without selecting runtime adapters. @aiUsage currentPrincipal must fail closed when no bearer request exists. */
export interface AdminIdentityDependencies {
  store: IdentityAuthorityRepo;
  currentPrincipal: () => ApiPrincipal;
}
