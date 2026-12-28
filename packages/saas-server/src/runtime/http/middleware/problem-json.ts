import "server-only";
import type { ErrorHandler, NotFoundHandler } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ApiEnv } from "@xsaas/saas-server/runtime/http/types.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { actionErrorToProblem, toProblemResponse } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { applyRateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";
import { runWithHttpOperation } from "@xsaas/saas-server/runtime/http/runtime/operation-context.ts";
// Machine clients get stable codes, never localized prose, so the copy here is deliberately
// untranslated: `code` is the contract, `detail` is a hint for a human reading a log.
// Deliberately more specific than the generic NOT_FOUND prose: a bad path is not a missing record.
const UNKNOWN_ENDPOINT_DETAIL = "Unknown API endpoint.";
const MALFORMED_BODY_DETAIL = "The request body is not valid JSON.";
/**
* Hono throws `HTTPException` from `validator()` when a body declared as JSON cannot be parsed
* (malformed, or empty) — before our validation hook ever runs. That is a caller mistake, so it
* has to become the same 400 a rejected field does instead of falling through to the unmapped 500.
*/
function toMappedError(error: unknown): unknown {
  if (error instanceof HTTPException && error.status === 400) {
    return new ActionError("INPUT_PARSE_ERROR", MALFORMED_BODY_DETAIL);
  }
  return error;
}
// Single exit for everything the routes throw: ActionError from the service layer, RateLimitError
// from the limiters, and anything unexpected (mapped to a 500 that leaks nothing).
export const problemJsonErrorHandler: ErrorHandler<ApiEnv> = (error, c) => {
  if (error.name === "AbortError") {
    throw error;
  }
  const complete = () => {
    const response = toProblemResponse(actionErrorToProblem({ error: toMappedError(error), request: c.req.raw }));
    const cacheControl = c.get("responseCacheControl");
    if (cacheControl) {
      response.headers.set("cache-control", cacheControl);
    }
    // A thrown handler unwinds past the rate-limit middleware, so the charged quota is published
    // here instead. A 429 already carries the bucket that refused it and is left alone.
    applyRateLimitHeaders({ headers: response.headers, quota: c.get("rateLimitQuota") });
    return response;
  };
  // Guard failures unwind middleware before Hono completes their error response.
  const operation = c.get("operationContext");
  return operation ? runWithHttpOperation({ operation, method: c.req.method, run: complete }) : complete();
};
export const problemJsonNotFoundHandler: NotFoundHandler<ApiEnv> = (c) => toProblemResponse(actionErrorToProblem({
  error: new ActionError("NOT_FOUND", UNKNOWN_ENDPOINT_DETAIL),
  request: c.req.raw,
}));
