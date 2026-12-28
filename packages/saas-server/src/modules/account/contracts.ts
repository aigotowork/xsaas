/** @aiPurpose Define personal profile, session and token-authorized recovery capabilities. */
import type { Locale } from "@xsaas/app/config/i18n/config.ts";
import type { ResetPasswordInput } from "@xsaas/saas-server/modules/identity/schemas/authentication/reset-password.schema.ts";
import type { UserSettingsSchema } from "@xsaas/saas-server/modules/identity/schemas/settings.schema.ts";
import type { SessionWithMeta, CurrentSession } from "@xsaas/saas-server/contracts/types.ts";

import type { ForgotPasswordInput } from "@xsaas/saas-server/modules/identity/schemas/authentication/forgot-password.schema.ts";
import type { VerifyEmailInput } from "@xsaas/saas-server/modules/identity/schemas/authentication/verify-email.schema.ts";

export interface AccountProfile {
  setUserLocale(input: { locale: Locale }): Promise<{ success: true }>;
  getCurrentUser(): Promise<CurrentSession["user"]>;
  updateUserProfile(input: UserSettingsSchema): Promise<{ success: true; user: CurrentSession["user"] }>;
}
export interface AccountSessions {
  getUserSessions(): Promise<SessionWithMeta[]>;
  revokeUserSession(input: { sessionId: string }): Promise<{ success: true }>;
}
export interface AccountService {
  profile: AccountProfile;
  sessions: AccountSessions;
}

export interface AccountRecovery {
  resetPassword(input: ResetPasswordInput): Promise<{ success: true }>;
  forgotPassword(input: ForgotPasswordCommand): Promise<{ success: true }>;
  verifyEmail(input: VerifyEmailCommand): Promise<{ success: true }>;
}

/** Trusted transport capabilities; native auth alone owns proof redemption and cookies. */
interface ForgotPasswordCommand {
  input: ForgotPasswordInput;
  getRequestHeaders?: () => Promise<Headers>;
}
export interface VerifyEmailCommand extends VerifyEmailInput {
  getRequestHeaders?: () => Promise<Headers>;
  applyResponseHeaders?: (headers: Headers) => Promise<void>;
}

/** Native endpoint capability; all calls request a Response for the existing safe error boundary. */
export interface AccountRecoveryAuth {
  resetPassword(input: { body: { token: string; newPassword: string }; asResponse: true }): Promise<Response>;
  requestPasswordReset(input: { body: { email: string }; headers?: Headers; asResponse: true }): Promise<Response>;
  verifyEmail(input: { query: { token: string }; headers: Headers; asResponse: true }): Promise<Response>;
}
