/** @aiPurpose Carry a trusted browser session reader through one HTTP invocation without framework request globals. */
import "server-only";
import { AsyncLocalStorage } from "node:async_hooks";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";

interface CookieSessionScope {
  readSession(): Promise<CookieSession | null>;
}

const cookieSessionScope = new AsyncLocalStorage<CookieSessionScope>();

/** @aiPurpose Supply admitted HTTP identity to existing service guards. @aiUsage The transport supplies its request-cached trusted reader; null remains anonymous and never falls back to framework cookies. */
export function runWithCookieSession<T>({ readSession, run }: CookieSessionScope & { run(): T }): T {
  return cookieSessionScope.run({ readSession }, run);
}

/** @aiPurpose Select the current invocation's reader without reading or caching identity. @aiUsage Undefined means no HTTP override; the selected reader may legitimately return null. */
export function getScopedCookieSessionReader(): CookieSessionScope["readSession"] | undefined {
  return cookieSessionScope.getStore()?.readSession;
}
