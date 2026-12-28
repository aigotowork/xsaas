/** @aiPurpose Resolve Better Auth browser identity or the active machine credential for application services. */
import "server-only";

import { readRequestTransportHeaders } from "@xsaas/saas-server/runtime/utils/http/request-transport.ts";
import { parseCookies } from "better-auth/cookies";
import { isAPIError } from "better-auth/api";
import { ROLES_ENUM } from "@xsaas/saas-server/modules/identity/policy/roles.ts";
import { SESSION_COOKIE_NAME } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { createApplicationAuth } from "@xsaas/saas-server/composition/identity/auth.ts";
import { createApplicationCurrentSessionReader, createApplicationSessionWorkspaceSelection } from "@xsaas/saas-server/composition/identity/session.ts";
import { isEnabledLocale } from "@xsaas/app/config/i18n/config.ts";
import type { CookieSession, CurrentSession, SessionValidationResult } from "@xsaas/saas-server/contracts/types.ts";
import { getInitials } from "@xsaas/saas-server/runtime/utils/formatting/name-initials.ts";
import { withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";
import { hasRequestReadScope, readInRequestScope, runWithRequestReadScope } from "@xsaas/saas-cloudflare/runtime/request-read-scope.ts";

const SESSION_SPAN_NAME = "app.auth.session.validate";
const SESSION_OUTCOME_ATTRIBUTE = "app.auth.session.outcome";
const SESSION_OUTCOME = { BANNED: "banned", MISSING: "missing", VALID: "valid" } as const;
const COOKIE_SESSION_READS = Symbol("cookie-session-reads");

export function readCookieSessionFromHeaders({ headers: requestHeaders }: { headers: Headers }): Promise<CookieSession | null> {
  const reads = readInRequestScope({ key: COOKIE_SESSION_READS, read: () => new Map<string, Promise<CookieSession | null>>() });
  const cookie = requestHeaders.get("cookie") ?? "";
  let session = reads.get(cookie);
  if (!session) {
    session = readSessionFromHeaders(requestHeaders);
    reads.set(cookie, session);
  }
  return session;
}

async function readSessionFromHeaders(requestHeaders: Headers): Promise<CookieSession | null> {
  const requestCookies = parseCookies(requestHeaders.get("cookie") ?? "");
  if (!requestCookies.has(SESSION_COOKIE_NAME) && !requestCookies.has(`__Secure-${SESSION_COOKIE_NAME}`)) {
    return null;
  }
  return withSpan({ name: SESSION_SPAN_NAME, run: async (span) => {
    const native = await getNativeSession(requestHeaders);
    if (!native || native.user.bannedAt) {
      span.setAttribute(SESSION_OUTCOME_ATTRIBUTE, native ? SESSION_OUTCOME.BANNED : SESSION_OUTCOME.MISSING);
      return null;
    }
    const { user, session } = native;
    const sessionUser = projectSessionUser(user);
    const workspace = await createApplicationSessionWorkspaceSelection({ owner: {
      id: sessionUser.id, email: sessionUser.email, firstName: sessionUser.firstName, lastName: sessionUser.lastName,
      emailVerified: sessionUser.emailVerified, bannedAt: sessionUser.bannedAt,
    } })
      .resolveSelectedWorkspace({ userId: user.id, selectedTeam: session.selectedTeam });
    span.setAttribute(SESSION_OUTCOME_ATTRIBUTE, SESSION_OUTCOME.VALID);
    return {
      kind: "cookie",
      id: session.id,
      userId: user.id,
      createdAt: session.createdAt.getTime(),
      expiresAt: session.expiresAt.getTime(),
      ip: session.ipAddress,
      userAgent: session.userAgent,
      ...workspace,
      user: sessionUser,
    };
  } });
}

function projectSessionUser(user: NonNullable<Awaited<ReturnType<typeof getNativeSession>>>["user"]): CookieSession["user"] {
  return {
    id: user.id, email: user.email,
    firstName: user.firstName ?? null, lastName: user.lastName ?? null,
    avatar: user.image ?? null,
    role: user.role === ROLES_ENUM.ADMIN ? ROLES_ENUM.ADMIN : ROLES_ENUM.USER,
    emailVerified: user.emailVerified,
    emailVerifiedAt: user.emailVerifiedAt ?? null,
    preferredLocale: isEnabledLocale(user.preferredLocale) ? user.preferredLocale : null,
    createdAt: user.createdAt, updatedAt: user.updatedAt, bannedAt: user.bannedAt ?? null,
    initials: getInitials(`${user.firstName ?? ""} ${user.lastName ?? ""}`),
  };
}

async function getNativeSession(requestHeaders: Headers) {
  try {
    return await createApplicationAuth().api.getSession({ headers: requestHeaders, query: { disableRefresh: true } });
  } catch (error) {
    if (isAPIError(error) && error.body?.code === "ACCOUNT_BANNED") {
      return null;
    }
    throw error;
  }
}

async function getCookieSession(): Promise<CookieSession | null> {
  return readCookieSessionFromHeaders({ headers: await readRequestTransportHeaders() });
}

/** A raw Worker request has no App Router cookie scope. */
export async function getSessionFromRequestCookies(request: Request): Promise<CookieSession | null> {
  if (!hasRequestReadScope() || (request.method !== "GET" && request.method !== "HEAD")) {
    return runWithRequestReadScope({ method: request.method, run: () => readCookieSessionFromHeaders({ headers: request.headers }) });
  }
  return readCookieSessionFromHeaders({ headers: request.headers });
}

export async function getCurrentSession(): Promise<SessionValidationResult> {
  return createApplicationCurrentSessionReader({ readCookieSession: getCookieSession })();
}

export async function requireCookieSession(): Promise<CookieSession> {
  const session = await getCurrentSession();

  if (!session) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }

  if (session.kind !== "cookie") {
    throw new ActionError("FORBIDDEN", { key: "Client.Errors.requiresBrowserSession" });
  }

  return session;
}

interface RequireSessionOptions {
  doNotThrowError?: boolean;
}

async function getRequiredVerifiedEmail(doNotThrowError = false) {
  const session = await getCurrentSession();

  if (!session && doNotThrowError) {
    return null;
  }

  if (!session) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }

  if (!session?.user?.emailVerified) {
    if (doNotThrowError) {
      return null;
    }

    throw new ActionError("FORBIDDEN", { key: "Client.Errors.emailVerificationRequired" });
  }

  return session;
}

// Overloads make the nullability visible at the type level: the default (throwing) form always
// resolves to a session, so callers don't need a dead `if (!session)` guard, while the explicit
// `doNotThrowError: true` opt-out is the only form that can resolve to null.
export function requireVerifiedEmail(options: { doNotThrowError: true }): Promise<CurrentSession | null>;
export function requireVerifiedEmail(options?: { doNotThrowError?: false }): Promise<CurrentSession>;
export function requireVerifiedEmail({
  doNotThrowError = false,
}: RequireSessionOptions = {}): Promise<CurrentSession | null> {
  return getRequiredVerifiedEmail(doNotThrowError);
}

async function getRequiredAdmin(doNotThrowError = false) {
  const session = await getCurrentSession();

  if (!session && doNotThrowError) {
    return null;
  }

  if (!session) {
    throw new ActionError("NOT_AUTHORIZED", { key: "Client.Errors.notAuthenticated" });
  }

  if (session.user.role !== ROLES_ENUM.ADMIN) {
    if (doNotThrowError) {
      return null;
    }

    throw new ActionError("FORBIDDEN", { key: "Client.Errors.notAuthorized" });
  }

  return session;
}

// Same overload pair as `requireVerifiedEmail`, and for the same reason: the default (throwing)
// form always resolves to a session, so an admin caller that needs the acting user's id does not
// have to write a dead null guard to get at it.
export function requireAdmin(options: { doNotThrowError: true }): Promise<CurrentSession | null>;
export function requireAdmin(options?: { doNotThrowError?: false }): Promise<CurrentSession>;
export function requireAdmin({
  doNotThrowError = false,
}: RequireSessionOptions = {}): Promise<CurrentSession | null> {
  return getRequiredAdmin(doNotThrowError);
}
