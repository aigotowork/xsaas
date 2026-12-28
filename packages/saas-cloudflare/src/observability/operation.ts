import "server-only";

import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { withSpan, recordSpanException } from "@xsaas/saas-cloudflare/runtime/trace.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { isNavigationSignal } from "./navigation";
export { isRedirectSignal } from "./navigation";

const OPERATION_SPAN_NAME = "app.operation";

export const OPERATION_ATTRIBUTES = {
  id: "app.operation.id",
  surface: "app.operation.surface",
  transport: "app.operation.transport",
  outcome: "app.operation.outcome",
} as const;

export const OPERATION_OUTCOME = {
  OK: "ok",
  INVALID_INPUT: "INPUT_PARSE_ERROR",
  RATE_LIMITED: "RATE_LIMITED",
  INTERNAL_ERROR: "INTERNAL_SERVER_ERROR",
  NAVIGATION: "navigation",
  CANCELLED: "cancelled",
} as const;

export function withOperationSpan<T>({ operationId, surface, transport, run }: {
  operationId: string;
  surface: "public" | "admin" | "app";
  transport: "api" | "action" | "rsc";
  run: (span: Span) => Promise<T>;
}): Promise<T> {
  return withSpan({
    name: OPERATION_SPAN_NAME,
    isExpected: (error) => classifyOperationError(error).expected,
    run: async (span) => {
      span.setAttributes({
        [OPERATION_ATTRIBUTES.id]: operationId,
        [OPERATION_ATTRIBUTES.surface]: surface,
        [OPERATION_ATTRIBUTES.transport]: transport,
        [OPERATION_ATTRIBUTES.outcome]: OPERATION_OUTCOME.OK,
      });

      try {
        return await run(span);
      } catch (error) {
        span.setAttribute(OPERATION_ATTRIBUTES.outcome, classifyOperationError(error).outcome);
        throw error;
      }
    },
  });
}

// Adapters that turn an exception into a result must record it before returning that result.
export function recordOperationError({ span, error }: { span: Span; error: unknown }): void {
  const { outcome, expected } = classifyOperationError(error);
  span.setAttribute(OPERATION_ATTRIBUTES.outcome, outcome);
  if (!expected) {
    recordSpanException({ span, error });
  }
}

export function classifyOperationError(error: unknown): { outcome: string; expected: boolean } {
  if (error instanceof Error && error.name === "AbortError") {
    return { outcome: OPERATION_OUTCOME.CANCELLED, expected: true };
  }
  if (error instanceof ActionError) {
    return { outcome: error.code, expected: true };
  }
  if (error instanceof RateLimitError) {
    return { outcome: OPERATION_OUTCOME.RATE_LIMITED, expected: true };
  }
  if (isNavigationSignal(error)) {
    return { outcome: OPERATION_OUTCOME.NAVIGATION, expected: true };
  }
  return { outcome: OPERATION_OUTCOME.INTERNAL_ERROR, expected: false };
}

