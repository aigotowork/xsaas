/** @aiPurpose Preserve framework import compatibility with native account and workspace identity rules. */
import "server-only";

export { createSessionIdentityReader, requireNormalizedSessionEmail } from "@xsaas/saas-server/modules/identity/sessions/identity.ts";
export type { SessionIdentityReader, SessionIdentityDependencies } from "@xsaas/saas-server/modules/identity/sessions/identity.ts";
