import "server-only";

import { createRequestAuthActions } from "@xsaas/saas-server/composition/identity/request-auth.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";

/** Bind native auth to the admitted transport's mutable request/response headers. */
export function createOperationAuthActions({ operation }: { operation: OperationContext }) {
  if (!operation.getRequestHeaders || !operation.applyResponseHeaders) {
    throw new Error("Native browser authentication requires transport headers.");
  }
  return createRequestAuthActions({ readRequestHeaders: operation.getRequestHeaders, applyResponseHeaders: operation.applyResponseHeaders });
}
