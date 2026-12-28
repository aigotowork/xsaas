/** @aiPurpose Resolve current identity without letting bearer traffic read cookies or stamp browser activity. */
import "server-only";

import { getBearerPrincipal, principalToSession } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import type { CurrentSessionDependencies } from "./ports";
import { getScopedCookieSessionReader } from "./cookie-session-scope";

/** @aiPurpose Apply current-session policy. @aiUsage Supply the request-cached cookie reader and an isolate-throttled activity effect. */
export function createCurrentSessionReader({ readCookieSession, touchUserLastActiveAt }: CurrentSessionDependencies): () => Promise<SessionValidationResult> {
  return async function getCurrentSession() {
    const principal = getBearerPrincipal();
    if (principal) {
      return principalToSession(principal);
    }
    const readSession = getScopedCookieSessionReader() ?? readCookieSession;
    const session = await readSession();
    if (session) {
      touchUserLastActiveAt(session.userId);
    }
    return session;
  };
}
