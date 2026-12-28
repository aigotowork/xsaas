/** @aiPurpose Adapt an injected internal API to authenticated MCP sessions. */
import "server-only";

import { createMcpHandler } from "agents/mcp/server";

import type { ApiApp } from "@xsaas/saas-server/runtime/http/types.ts";
import { adminApiDocument } from "@xsaas/saas-server/runtime/http/admin/generated-document.ts";
import { ADMIN_MCP_PATH, SITE_NAME } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import type { AdminIdentity } from "@xsaas/saas-server/modules/administration/admin-principal/contracts.ts";
import { isAdminScope } from "@xsaas/saas-server/runtime/operation/admin-scopes.ts";
import { actionErrorToProblem, toProblemResponse } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { runWithPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import type { BearerPrincipalResolver } from "@xsaas/saas-server/modules/oauth/index.ts";
import { buildDerivedMcpServer } from "@xsaas/saas-server/runtime/mcp/derived-server.ts";
import type { McpToolDescriptor } from "@xsaas/saas-server/runtime/mcp/derive-tools.ts";
import { requireMcpPrincipal, resolveMcpPrincipal } from "@xsaas/saas-server/runtime/mcp/principal.ts";

// The internal MCP server. Same derivation and the same plumbing as the public one in `./index.ts`
// — a different document and a different app, which is the whole reason those are two artifacts.
//
// Unadvertised: this endpoint is absent from the RFC 9727 catalog, from llms.txt, and from every
// `WWW-Authenticate` challenge the public surface sends. Staff find it on the admin panel page.
// The refusal below keeps that property: it adds no challenge header and names no endpoint.

const MISSING_CREDENTIAL = "The admin MCP endpoint requires an authenticated credential.";

/**
 * Fails closed. Every internal operation declares an `admin:*` scope, so a descriptor whose scope
 * is missing or outside the internal catalog is a document this code does not understand — it is
 * dropped rather than offered.
 */
function isReachable({
  descriptor,
  principal,
}: {
  descriptor: McpToolDescriptor;
  principal: ApiPrincipal;
}): boolean {
  if (!descriptor.scope || !isAdminScope(descriptor.scope)) {
    return false;
  }

  return principal.scopes.includes(descriptor.scope);
}

/**
 * The session is authorized at the HTTP boundary below, so this only re-reads who the caller is.
 * A non-admin credential therefore never reaches a single tool listing.
 */
async function createAdminMcpServer({ app, requestInfo, resolveBearerPrincipal }: {
  app: ApiApp;
  requestInfo?: Request;
  resolveBearerPrincipal: BearerPrincipalResolver;
}) {
  const principal = await requireMcpPrincipal({ missingCredentialMessage: MISSING_CREDENTIAL, resolveBearerPrincipal });

  return buildDerivedMcpServer({
    name: `${SITE_NAME} admin MCP`,
    document: adminApiDocument(),
    app,
    principal,
    requestInfo,
    isReachable: (descriptor) => isReachable({ descriptor, principal }),
  });
}

/**
 * Authorization runs here rather than in the factory, and that placement is the point:
 * `createMcpHandler` awaits the factory inside a `try` and maps any throw to HTTP 500 with JSON-RPC
 * `-32603`, so an expected refusal would read as an outage. Here it becomes the same problem+json
 * document the REST surface answers with, and the handler never runs.
 *
 * @returns the refusal response, or the admitted principal for the request's server factory.
 */
async function refuseUnauthorized({
  request,
  ctx,
  createIdentity,
  resolveBearerPrincipal,
}: {
  request: Request;
  ctx: ExecutionContext;
  createIdentity: () => AdminIdentity;
  resolveBearerPrincipal: BearerPrincipalResolver;
}): Promise<Response | ApiPrincipal> {
  try {
    // The OAuth provider validated the credential and left its props on `ctx`. They are read from
    // there because the handler's own auth context does not exist until the factory runs.
    const principal = await resolveMcpPrincipal({ props: ctx.props, resolveBearerPrincipal });

    if (!principal) {
      throw new ActionError("NOT_AUTHORIZED", MISSING_CREDENTIAL);
    }

    // Any internal scope opens a session; `isReachable` above then hides the tools this credential
    // cannot call, and each call re-asserts its own scope through the route's own guard.
    await createIdentity().assertAnyPrincipal({ principal });

    return principal;
  } catch (error) {
    return toProblemResponse(actionErrorToProblem({ error, request }));
  }
}

/** @aiPurpose Connect internal MCP to an initialized API instance. @aiUsage Construct once per application graph; admission and principal resolution run on every request. */
export function createAdminMcpApiHandler({ app, createIdentity, resolveBearerPrincipal }: {
  app: ApiApp;
  createIdentity: () => AdminIdentity;
  resolveBearerPrincipal: BearerPrincipalResolver;
}) {
  // Origin/Host validation belongs to the endpoint; the Worker and OAuth provider run before this handler.
  const handler = createMcpHandler(({ requestInfo }) => createAdminMcpServer({ app, requestInfo, resolveBearerPrincipal }), {
    route: ADMIN_MCP_PATH,
    allowedOriginHostnames: "*",
  });
  return {
    fetch: async (request: Request, workerEnv: Env, ctx: ExecutionContext): Promise<Response> => {
      const admission = await refuseUnauthorized({ request, ctx, createIdentity, resolveBearerPrincipal });

      return admission instanceof Response ? admission
        : await runWithPrincipal(admission, () => handler(request, workerEnv, ctx));
    },
  };
}
