/** @aiPurpose Authenticate passwords through native authority with shared throttle and fresh-cookie semantics. */
import "server-only";
import type { AuthActions } from "./contracts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { assertPasswordAuthResponse } from "./password-response";
import { isEnabledLocale, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { AccountWorkspaceAnalytics } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/contracts.ts";
import type { AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/facts.ts";
import { normalizeEmail } from "@xsaas/saas-server/contracts/validation.ts";
import { getPasswordSignInRateLimitKey } from "./rate-limit";
import { RATE_LIMITS, withRateLimit } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

export interface SignInResult { preferredLocale: Locale | null }
export interface SignInSuccess extends SignInResult { success: true }

export interface SignInWithPasswordParams {
  email: string;
  password: string;
  analytics?: AccountWorkspaceAttribution;
  accountWorkspace?: Pick<AccountWorkspaceAnalytics, "recordLogin">;
  authActions: AuthActions;
  auth: { getSession(input: { headers: Headers }): Promise<{ user: { id: string; preferredLocale?: string | null } } | null> };
  readSessionHeaders(): Promise<Headers>;
  /** HTTP supplies its trusted IP (including null); framework Actions may use their native adapter. */
  clientIp?: string | null;
}

/** @aiPurpose Authenticate without issuing application-owned sessions. @aiUsage Supply validated credentials, trusted transport headers and the native auth capability; readSessionHeaders must include cookies written by authActions. */
export async function signInWithPassword({ email, password, analytics, accountWorkspace, authActions, auth, readSessionHeaders, clientIp }: SignInWithPasswordParams): Promise<SignInSuccess> {
  const canonicalEmail = normalizeEmail(email);
  const accountIdentifier = await getPasswordSignInRateLimitKey(canonicalEmail);
  return withRateLimit(
    () => withRateLimit(
      () => authenticateWithPassword({ email: canonicalEmail, password, analytics, accountWorkspace, authActions, auth, readSessionHeaders }),
      { ...RATE_LIMITS.SIGN_IN_ACCOUNT, userIdentifier: accountIdentifier, resetOnSuccess: true },
    ),
    { ...RATE_LIMITS.SIGN_IN, clientIp },
  );
}

async function authenticateWithPassword({ email, password, analytics, accountWorkspace, authActions, auth, readSessionHeaders }: SignInWithPasswordParams): Promise<SignInSuccess> {
  await assertPasswordAuthResponse({ response: await authActions.call({ path: "/sign-in/email", body: { email, password } }) });
  // Native auth just wrote cookies; the admitted operation's cached anonymous identity is stale.
  const session = await auth.getSession({ headers: await readSessionHeaders() });
  if (!session) {
    throw new ActionError("INTERNAL_SERVER_ERROR", { key: "Client.Errors.unexpected" });
  }
  await accountWorkspace?.recordLogin({ analytics, method: "password", userId: session.user.id });
  return { success: true, preferredLocale: isEnabledLocale(session.user.preferredLocale) ? session.user.preferredLocale : null };
}
