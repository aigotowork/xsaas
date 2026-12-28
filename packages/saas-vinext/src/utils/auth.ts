/** @aiPurpose Keep framework cookie effects at the Vinext boundary. */
import "server-only";

import { cookies } from "next/headers";
import { AUTH_SESSION_PRESENT_COOKIE_NAME, SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";

export { getCurrentSession, getSessionFromRequestCookies, requireCookieSession, requireVerifiedEmail, requireAdmin } from "@xsaas/saas-server/composition/identity/current-session.ts";

export async function deleteSessionTokenCookie(): Promise<void> {
  const store = await cookies();
  store.delete(SESSION_COOKIE_NAME);
  store.delete(`__Secure-${SESSION_COOKIE_NAME}`);
  store.delete(AUTH_SESSION_PRESENT_COOKIE_NAME);
}
