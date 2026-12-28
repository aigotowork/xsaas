/** @aiPurpose Define the bounded staff projection of native authentication evidence. */
import type { AdminAccountMethodFact, AdminBrowserSession, AdminAuthenticationEvent, AdminAuthenticationEmail } from "@xsaas/saas-server/modules/account/administration/native-identity/model.ts";

export interface NativeIdentityRepo {
  readAccountMethods(input: { userId: string }): Promise<AdminAccountMethodFact[]>;
  listSessions(input: { userId: string; now: Date; offset: number; limit: number }): Promise<AdminBrowserSession[]>;
  deleteSession(input: { userId: string; sessionId: string }): Promise<boolean>;
  readAuthenticationEvents(input: { userId: string; now: Date; limit: number }): Promise<AdminAuthenticationEvent[]>;
  readAuthenticationEmails(input: { email: string; limit: number }): Promise<AdminAuthenticationEmail[]>;
}
