/** @aiPurpose Acquire native proof lookup and signing authority without authentication callbacks. */
import "server-only";
import { betterAuth } from "better-auth/minimal";
import { SITE_URL } from "@xsaas/app/config/constants.ts";
import type { getDB } from "@xsaas/saas-cloudflare/database/index.ts";
import type { AuthEmailProofDependencies } from "@xsaas/saas-server/modules/identity/auth/ports.ts";
import { AUTH_USER_FIELDS, AUTH_VERIFICATION_STORAGE, requireAuthSecret } from "./native-settings";
import { createAuthStorageAdapter } from "@xsaas/saas-server/modules/identity/repository/index.ts";

/** @aiPurpose Share native hashed lookup, legacy fallback and JWT secret with authentication. @aiUsage Only the context is exposed; never redeem proofs or create sessions here. */
export function createAuthEmailProofAuthority({ db, secret }: { db: ReturnType<typeof getDB>; secret: string | undefined }): AuthEmailProofDependencies["authority"] {
  return betterAuth({
    baseURL: SITE_URL,
    secret: requireAuthSecret(secret),
    database: createAuthStorageAdapter({ db }),
    user: { fields: AUTH_USER_FIELDS },
    verification: AUTH_VERIFICATION_STORAGE,
  }).$context;
}
