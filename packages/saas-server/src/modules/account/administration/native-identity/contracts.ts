/** @aiPurpose Define safe incoming identity, browser-session and diagnostic projections. */

import type { AdminUserSessionsQuery, RevokeAdminUserSessionInput } from "@xsaas/saas-server/modules/identity/schemas/admin-identity.schema.ts";

/** @aiPurpose State browser-only staff identity operations. @aiUsage Supply authoritative passkey count from the already-read user detail; do not list that store twice. */
export interface NativeIdentityAdministration {
  getAuthenticationMethods(input: { userId: string; passkeyCount: number }): Promise<AdminAuthenticationMethod[]>;
  listSessions(input: AdminUserSessionsQuery): Promise<AdminBrowserSessionPage>;
  revokeSession(input: RevokeAdminUserSessionInput): Promise<{ revoked: boolean }>;
  getDiagnostics(input: { userId: string; email: string | null }): Promise<AdminIdentityDiagnostics>;
}

import type { AdminAuthenticationMethod, AdminBrowserSessionPage, AdminIdentityDiagnostics } from "./model";
export type { AdminAuthenticationMethod, AdminAccountMethodFact, AdminBrowserSession, AdminBrowserSessionPage, AdminAuthenticationEvent, AdminAuthenticationEmail, AdminIdentityDiagnostics } from "./model";
