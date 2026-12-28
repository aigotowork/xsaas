import type { GeneratedApiKey } from "./model";
import type { ApiKeyRepo } from "@xsaas/saas-server/modules/api-keys/repository/index.ts";
/** @aiPurpose Isolate key policy from D1, current identity, randomness and legacy cache effects. */
import type { CurrentSession } from "@xsaas/saas-server/contracts/types.ts";
import type { ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";

import type { ApiKeyFeaturePolicy, ApiKeyMaintenance } from "./contracts";

export interface ApiKeyAccess {
  requireVerifiedEmail(): Promise<CurrentSession>;
  getBearerPrincipal(): ApiPrincipal | undefined;
  assertAccountAudience(): void;
  requireTeamPermission(teamId: string): Promise<unknown>;
}
export interface ApiKeyDependencies {
  repo: ApiKeyRepo;
  access: ApiKeyAccess;
  feature: ApiKeyFeaturePolicy;
  maintenance: ApiKeyMaintenance;
  now: () => Date;
  createId: () => string;
  generate: (input: { prefix: string }) => Promise<GeneratedApiKey>;
  deleteCache: (input: { keyHash: string }) => Promise<void>;
}
