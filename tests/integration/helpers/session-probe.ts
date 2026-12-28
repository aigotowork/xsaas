/** @aiPurpose Create native D1 sessions and exercise the application's browser identity boundary. */
import { makeSignature } from "better-auth/crypto";

import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { getSessionFromRequestCookies } from "@xsaas/saas-vinext/utils/auth.ts";

/** @aiPurpose Seed a native session with its signed browser cookie. @aiUsage Pass a verified fixture user id. */
export async function createNativeSession(userId: string) {
  const context = await createApplicationAuth().$context;
  const session = await context.internalAdapter.createSession(userId);
  if (!session) {
    throw new Error("Native fixture session was not created");
  }
  const signature = await makeSignature(session.token, context.secret);
  const cookie = `${context.authCookies.sessionToken.name}=${encodeURIComponent(`${session.token}.${signature}`)}`;
  return { session, cookie };
}

/** @aiPurpose Resolve a fixture cookie through authoritative authentication. @aiUsage Supply the signed cookie header. */
export async function getCurrentSessionForCookie(cookie: string) {
  return getSessionFromRequestCookies(new Request("https://example.com", { headers: { cookie } }));
}
