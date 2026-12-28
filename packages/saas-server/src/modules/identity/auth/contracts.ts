/** @aiPurpose Define registration refusal separately from existing-account suspension. */
export interface RegistrationPolicy {
  isEmailBlocked(email: string): Promise<boolean>;
  assertEmailNotBlocked(input: {
    email: string;
    messageKey?: "Client.Auth.SignUp.errorEmailNotAllowed" | "Client.Dashboard.Teams.errorInvitationEmailNotAllowed";
  }): Promise<void>;
}

export interface AuthUserAnalyticsInput {
  userId: string;
  context: NativeAuthAnalyticsContext | null;
}

/** The subset shared by native database hooks and endpoint after hooks; no framework request scope. */
export interface NativeAuthAnalyticsContext {
  path?: string;
  headers?: Headers;
  params?: { id?: string };
  body?: { provider?: unknown } | null;
  context?: {
    session?: { user: { id: string } } | null;
    newSession?: { session: { id: string; createdAt?: Date }; user: { id: string } } | null;
  };
}

/** Best-effort projection of committed native auth facts; never authentication state. */
export interface AuthAnalytics {
  recordAuthUserCreated(input: AuthUserAnalyticsInput): Promise<void>;
  recordAuthUserVerified(input: AuthUserAnalyticsInput): Promise<void>;
  recordNativeAuthLogin(input: { context: NativeAuthAnalyticsContext | null }): Promise<void>;
}

export interface AuthEmailProofs {
  /** Read-only native proof projection; absence, expiry and ineligible identities return null. */
  legacyContentExpiry(input: { payload: Extract<import("@xsaas/saas-server/modules/email/transactional-payload.ts").EmailSendJobPayload, { template: "password-reset" | "email-verification" }> }): Promise<string | null>;
}

export interface AuthActionInput {
  path: string;
  body?: object;
  method?: "GET" | "POST";
}
export interface AuthActions {
  call(input: AuthActionInput): Promise<Response>;
}
