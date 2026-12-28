import "server-only";

import type { Context, Next } from "hono";

import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import type { ApiOperationAudience } from "@xsaas/saas-server/runtime/operation/audience.ts";
import { getBearerPrincipal, type ApiPrincipal } from "@xsaas/saas-server/runtime/operation/principal.ts";
import { OPERATION_ATTRIBUTES, recordOperationError, withOperationSpan } from "@xsaas/saas-cloudflare/observability/operation.ts";

const API_ATTRIBUTES = {
  scope: "app.api.scope",
  audience: "app.api.audience",
  principalKind: "app.api.principal_kind",
  statusCode: "http.response.status_code",
} as const;
const NO_SCOPE = "none";
const NO_PRINCIPAL = "none";
const PRINCIPAL_KIND_VALUES = {
  "api-key": "api_key",
  "oauth-grant": "oauth_grant",
} as const satisfies Record<ApiPrincipal["kind"], string>;

// Hono serves the API outside vinext, so no route span exists. This span wraps the guard and the
// rest of the chain, so its duration is the operation time. Shared by both operation surfaces.
export function traceApiOperation({
  c,
  next,
  operation,
  guard,
}: {
  c: Context<ApiEnv>;
  next: Next;
  operation: TracedOperation;
  guard: () => void | Promise<unknown>;
}): Promise<void> {
  return withOperationSpan({
    operationId: operation.operationId,
    surface: operation.surface,
    transport: "api",
    run: async (span) => {
      if (span.isTraced) {
        const principal = getBearerPrincipal();

        span.setAttributes({
          [API_ATTRIBUTES.scope]: operation.scope ?? NO_SCOPE,
          [API_ATTRIBUTES.audience]: operation.audience,
          [API_ATTRIBUTES.principalKind]: principal
            ? PRINCIPAL_KIND_VALUES[principal.kind]
            : NO_PRINCIPAL,
        });
      }

      await guard();
      await next();

      // Hono and the contract adapter retain handled failures on the request context.
      if (c.error) {
        recordOperationError({ span, error: c.error });
      } else if (c.res.status >= 400) {
        span.setAttribute(OPERATION_ATTRIBUTES.outcome, `${Math.floor(c.res.status / 100)}xx`);
      }
      span.setAttribute(API_ATTRIBUTES.statusCode, c.res.status);
    },
  });
}

interface TracedOperation {
  surface: "public" | "admin" | "app";
  operationId: string;
  /** A scope name from a fixed catalog, or null for the one unscoped operation. */
  scope: string | null;
  audience: ApiOperationAudience;
}
