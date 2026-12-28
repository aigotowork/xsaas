/** @aiPurpose Apply one operation policy to trusted transport identity and request facts. */
import "server-only";

import { os } from "@orpc/server";

import type { PublicOperationPolicy } from "@xsaas/saas-server/contracts/public-operation.ts";
import type { BrowserOperationPolicy } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { AdminOperationPolicy } from "@xsaas/saas-server/contracts/admin-operation.ts";
import type { CookieSession } from "@xsaas/saas-server/contracts/types.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/facts.ts";
import { getBearerPrincipal, requirePrincipal, requireScope } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { consumeRateLimit, RATE_LIMITS, type RateLimitSnapshot } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

export interface OperationContext {
  authorize: () => Promise<RateLimitSnapshot | null>;
  getLocale: () => Promise<Locale>;
  getAnalyticsAttribution: (input: { userId: string }) => Promise<AccountWorkspaceAttribution>;
  getRequestHeaders?: () => Promise<Headers>;
  applyResponseHeaders?: (headers: Headers) => Promise<void>;
  getClientIp?: () => Promise<string | null>;
  getOptionalUserId?: () => Promise<string | undefined>;
  getCookieSession?: () => Promise<CookieSession | null>;
}

interface OperationContextOptions {
  policy: OperationPolicy;
  clientIp: string | null;
  teamId?: string;
  authorizeSession?: (requirement: NonNullable<PublicOperationPolicy["sessionAuth"]>) => Promise<{ userId: string }>;
  authorizeAdmin?: () => Promise<{ userId: string }>;
  assertCapability?: OperationCapabilityGuard;
  assertAudience?: OperationAudienceGuard;
  getOptionalUserId?: () => Promise<string | undefined>;
  getLocale?: OperationContext["getLocale"];
  getAnalyticsAttribution?: OperationContext["getAnalyticsAttribution"];
  getRequestHeaders?: OperationContext["getRequestHeaders"];
  applyResponseHeaders?: OperationContext["applyResponseHeaders"];
  getCookieSession?: OperationContext["getCookieSession"];
}

export type OperationPolicy = PublicOperationPolicy | BrowserOperationPolicy | AdminOperationPolicy;

/** @aiPurpose Admit an explicitly selected domain capability. @aiUsage Inject from trusted composition when the operation declares a capability. */
export type OperationCapabilityGuard = (capability: NonNullable<BrowserOperationPolicy["capability"]>) => void | Promise<void>;
/** @aiPurpose Narrow a bearer credential to its declared operation audience. @aiUsage Inject the native guard only for applications selecting account/team bearer operations. */
export type OperationAudienceGuard = (input: { audience: "account" | "team"; teamId?: string }) => void;

/** @aiPurpose Share one preflight between admission and middleware. @aiUsage Supply request facts only from trusted server adapters. */
export function createOperationContext({ policy, clientIp, teamId, authorizeSession, authorizeAdmin, assertCapability, assertAudience, getOptionalUserId, getLocale, getAnalyticsAttribution, getRequestHeaders, applyResponseHeaders, getCookieSession }: OperationContextOptions): OperationContext {
  let authorization: Promise<RateLimitSnapshot | null> | undefined;
  let locale: Promise<Locale> | undefined;
  return {
    authorize: () => authorization ??= enforceOperationPolicy({ policy, clientIp, teamId, authorizeSession, authorizeAdmin, assertCapability, assertAudience, getOptionalUserId }),
    getLocale: () => locale ??= getLocale?.() ?? Promise.resolve(DEFAULT_LOCALE),
    getAnalyticsAttribution: getAnalyticsAttribution ?? (() => Promise.resolve({ sourceSurface: "system", contextId: null })),
    getRequestHeaders,
    applyResponseHeaders,
    getClientIp: () => Promise.resolve(clientIp),
    getOptionalUserId,
    getCookieSession,
  };
}

export const operationMiddleware = os.$context<{ operation: OperationContext }>().middleware(async ({ context, next }) => {
  await context.operation.authorize();
  markInvocationPhase("procedure");
  return next();
});

/** Read only the admitted transport's cookie identity; never fall back to ambient framework state. */
export async function requireOperationCookieSession({ operation }: { operation: OperationContext }): Promise<CookieSession> {
  const session = await operation.getCookieSession?.();
  if (!session) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }
  return session;
}

/** Supply a context-provider field after the operation's session/live-admin admission. */
export async function getOperationActorId({ operation }: { operation: OperationContext }): Promise<string> {
  const principal = getBearerPrincipal();
  if (principal) {
    return principal.userId;
  }
  return (await requireOperationCookieSession({ operation })).userId;
}

async function enforceOperationPolicy({ policy, clientIp, teamId, authorizeSession, authorizeAdmin, assertCapability, assertAudience, getOptionalUserId }: OperationContextOptions): Promise<RateLimitSnapshot | null> {
  markInvocationPhase("identity");
  if ("capability" in policy && policy.capability === "cms") {
    if (!assertCapability) {
      throw new Error("Operation capability admission is not configured.");
    }
    await assertCapability(policy.capability);
  }
  let userId = await authorizeOperationIdentity({ policy, teamId, authorizeSession, authorizeAdmin, assertAudience });

  if (policy.rateLimitKey === "user-or-ip" && !userId) {
    userId = await getOptionalUserId?.();
  }
  if (policy.rateLimitKey === "user" && !userId) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }

  const rule = typeof policy.rateLimit === "string" ? RATE_LIMITS[policy.rateLimit] : policy.rateLimit;
  return rule
    ? consumeRateLimit({ ...rule, clientIp, userIdentifier: policy.rateLimitKey === "user" || policy.rateLimitKey === "user-or-ip" ? userId : undefined })
    : null;
}

async function authorizeOperationIdentity({ policy, teamId, authorizeSession, authorizeAdmin, assertAudience }: Pick<OperationContextOptions, "policy" | "teamId" | "authorizeSession" | "authorizeAdmin" | "assertAudience">): Promise<string | undefined> {
  switch (policy.auth) {
    case "bearer": {
      if (!authorizeSession) {
        return authorizeBearerPrincipal({ policy, teamId, assertAudience });
      }
      if (!policy.sessionAuth) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return (await authorizeSession(policy.sessionAuth)).userId;
    }
    case "admin": {
      if (!authorizeAdmin) {
        throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
      }
      return (await authorizeAdmin()).userId;
    }
    case "session":
    case "verified": {
      if (!authorizeSession) {
        throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
      }
      return (await authorizeSession(policy.auth === "verified" ? "verified" : "required")).userId;
    }
    default:
      return undefined;
  }
}

function authorizeBearerPrincipal({ policy, teamId, assertAudience }: { policy: PublicOperationPolicy; teamId?: string; assertAudience?: OperationAudienceGuard }): string {
  const userId = requirePrincipal().userId;
  if (policy.audience === "account" || policy.audience === "team") {
    if (!assertAudience) {
      throw new Error("Operation audience admission is not configured.");
    }
    assertAudience({ audience: policy.audience, teamId });
  }
  if (policy.scope !== null) {
    requireScope(policy.scope);
  }
  return userId;
}
