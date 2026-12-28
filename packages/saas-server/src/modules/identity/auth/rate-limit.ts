/** @aiPurpose Give native HTTP and Action password sign-in one canonical account throttle identity. */
import "server-only";

import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { hashToken } from "@xsaas/saas-server/runtime/utils/random-token.ts";

/** @aiPurpose Share one opaque key for equivalent email spellings. @aiUsage Use for SIGN_IN_ACCOUNT on both native auth HTTP and the password Action. */
export async function getPasswordSignInRateLimitKey(email: string): Promise<string> {
  return `account:${await hashToken(normalizeEmail(email))}`;
}
