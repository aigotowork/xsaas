import "server-only";

import type { Context, MiddlewareHandler } from "hono";

import { enforceAnonRateLimit } from "@xsaas/saas-server/runtime/http/middleware/rate-limit.ts";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { OAUTH_PROTECTED_RESOURCE_PATH } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { actionErrorToProblem, toProblemResponse } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { getBearerPrincipal, runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { rateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { looksLikeApiKey } from "@xsaas/saas-server/modules/api-keys/format.ts";
import { withSpan } from "@xsaas/saas-cloudflare/runtime/trace.ts";
import type { RateLimitSnapshot } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

const AUTH_SPAN_NAME = "app.api.auth";
const AUTH_OUTCOME_ATTRIBUTE = "app.api.auth.outcome";
// Which door admitted the caller, or why none did.
const AUTH_OUTCOMES = {
  INHERITED: "inherited",
  PROPS: "props",
  HEADER: "header",
  MISSING: "missing",
  MALFORMED: "malformed",
  INVALID: "invalid",
} as const;

const BEARER_SCHEME = "Bearer ";
const MISSING_CREDENTIAL_DETAIL = "A bearer credential is required.";
const INVALID_CREDENTIAL_DETAIL = "The bearer credential is not valid.";

function readBearerToken(header: string | undefined): string | null {
  if (!header || !header.startsWith(BEARER_SCHEME)) {
    return null;
  }

  return header.slice(BEARER_SCHEME.length).trim() || null;
}

function unauthorized({
  c,
  detail,
  tokenPresented,
  quota,
}: {
  c: Context<ApiEnv>;
  detail: string;
  tokenPresented: boolean;
  /** The anonymous bucket this attempt was charged against, so a client can see it draining. */
  quota: RateLimitSnapshot | null;
}): Response {
  const problem = actionErrorToProblem({
    error: new ActionError("NOT_AUTHORIZED", detail),
    request: c.req.raw,
  });

  if (quota) {
    Object.assign(problem.headers, rateLimitHeaders(quota));
  }

  // RFC 9728: the path-suffixed resource metadata URL is how an MCP or OAuth client discovers
  // the authorization server straight from a 401 and starts the connect dance unattended.
  const url = new URL(c.req.url);
  const resourceMetadata = `${url.origin}${OAUTH_PROTECTED_RESOURCE_PATH}${url.pathname}`;

  problem.headers["www-authenticate"] = tokenPresented
    ? `Bearer error="invalid_token", error_description="${INVALID_CREDENTIAL_DETAIL}", resource_metadata="${resourceMetadata}"`
    : `Bearer resource_metadata="${resourceMetadata}"`;

  return toProblemResponse(problem);
}

// Bearer operations establish the principal bridge before the policy and service layer run.
export function createApiAuth({
  resolveBearerPrincipal,
  getApiKeyPrincipal,
  revalidateApiKeyPrincipal,
}: ApiAuthDependencies): MiddlewareHandler<ApiEnv> {
  return async (c, next) => {
    markInvocationPhase("identity");
    const authenticate = c.get("authenticateBearer");
    if (authenticate) {
      return authenticate();
    }
    // The span ends before `next()`, so it times the credential check and not the operation.
    let result: ApiAuthResult;
    try {
      result = await withSpan({
        name: AUTH_SPAN_NAME,
        run: async (span) => {
          const resolved = await resolveApiAuth(c);
          span.setAttribute(AUTH_OUTCOME_ATTRIBUTE, resolved.outcome);

          return resolved;
        },
      });
    } catch (error) {
      if (error instanceof ActionError) {
        return toProblemResponse(actionErrorToProblem({ error, request: c.req.raw }));
      }
      throw error;
    }

    if ("response" in result) {
      return result.response;
    }

    c.set("principal", result.principal);

    return runWithPrincipal(result.principal, () => next());
  };

  async function resolveApiAuth(c: Context<ApiEnv>): Promise<ApiAuthResult> {
    // Each MCP tool dispatch refreshes API keys, including a principal admitted before a mutation.
    const inherited = getBearerPrincipal();

    if (inherited) {
      const principal = await revalidateApiKeyPrincipal(inherited);
      if (principal) {
        return { outcome: AUTH_OUTCOMES.INHERITED, principal };
      }
      const quota = await enforceAnonRateLimit(c);
      return {
        outcome: AUTH_OUTCOMES.INVALID,
        response: unauthorized({ c, detail: INVALID_CREDENTIAL_DETAIL, tokenPresented: true, quota }),
      };
    }

    // In production the OAuth provider has already validated the credential and put its props on
    // `ctx`, and rejects a failed one before this middleware runs. The header path below only serves
    // direct in-process dispatch (tests, MCP) — which is why it charges the anon bucket itself.
    const fromProps = await resolveBearerPrincipal(c.executionCtx?.props);

    if (fromProps) {
      return { outcome: AUTH_OUTCOMES.PROPS, principal: fromProps };
    }

    const token = readBearerToken(c.req.header("authorization"));

    if (!token) {
      const quota = await enforceAnonRateLimit(c);
      return {
        outcome: AUTH_OUTCOMES.MISSING,
        response: unauthorized({
          c,
          detail: MISSING_CREDENTIAL_DETAIL,
          tokenPresented: false,
          quota,
        }),
      };
    }

    // Cheap prefix + checksum sniff: a garbage token never reaches D1 or KV.
    if (!looksLikeApiKey(token)) {
      const quota = await enforceAnonRateLimit(c);
      return {
        outcome: AUTH_OUTCOMES.MALFORMED,
        response: unauthorized({ c, detail: INVALID_CREDENTIAL_DETAIL, tokenPresented: true, quota }),
      };
    }

    const principal = await getApiKeyPrincipal(token);

    if (!principal) {
      const quota = await enforceAnonRateLimit(c);
      return {
        outcome: AUTH_OUTCOMES.INVALID,
        response: unauthorized({ c, detail: INVALID_CREDENTIAL_DETAIL, tokenPresented: true, quota }),
      };
    }

    return { outcome: AUTH_OUTCOMES.HEADER, principal };
  }
}

// Keyed on `outcome`, so only an admitting door can carry a principal, and only a refusal a response.
type ApiAuthResult =
  | { outcome: typeof AUTH_OUTCOMES.INHERITED; principal: ApiPrincipal }
  | { outcome: typeof AUTH_OUTCOMES.PROPS | typeof AUTH_OUTCOMES.HEADER; principal: ApiPrincipal }
  | {
      outcome: typeof AUTH_OUTCOMES.MISSING | typeof AUTH_OUTCOMES.MALFORMED | typeof AUTH_OUTCOMES.INVALID;
      response: Response;
    };

/** Application-selected credential callbacks; none falls back to an ambient provider. */
export interface ApiAuthDependencies {
  resolveBearerPrincipal: BearerPrincipalResolver;
  getApiKeyPrincipal(token: string): Promise<ApiPrincipal | null>;
  /** Revalidate inherited API keys before each dispatch; preserve OAuth principals. */
  revalidateApiKeyPrincipal(principal: ApiPrincipal): Promise<ApiPrincipal | null>;
}
