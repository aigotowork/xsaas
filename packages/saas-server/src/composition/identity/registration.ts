/** @aiPurpose Compose uncached registration and invitation admission independently of account administration. */
import "server-only";
import { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import { createRegistrationPolicy } from "@xsaas/saas-server/modules/identity/auth/blocked-email-guard.ts";
import type { RegistrationPolicy } from "@xsaas/saas-server/modules/identity/auth/contracts.ts";
import { createRegistrationRepo } from "@xsaas/saas-server/modules/identity/repository/registration/index.ts";

/** @aiPurpose Assemble the registration decision. @aiUsage Existing account enforcement uses ban policy. */
export function createApplicationRegistrationPolicy(): RegistrationPolicy {
  return createRegistrationPolicy({ repo: createRegistrationRepo({ db: getDB() }) });
}
