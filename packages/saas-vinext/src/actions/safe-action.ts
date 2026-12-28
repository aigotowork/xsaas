
import { clientErrorsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import "server-only";

import { runWithFrameworkRequest } from "@xsaas/saas-vinext/utils/request-transport.ts";
import { createSafeActionClient } from "next-safe-action";
import { unstable_rethrow } from "next/navigation";
import { translateMessage, getMessages } from "@xsaas/saas-vinext/i18n/server.ts";
import { ActionError, type ActionErrorMessageKey } from "@xsaas/saas-server/contracts/action-error.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import { actionMetadataSchema } from "@xsaas/saas-server/contracts/schemas/action-metadata.schema.ts";
import { isRedirectSignal, OPERATION_ATTRIBUTES, OPERATION_OUTCOME, recordOperationError, withOperationSpan } from "@xsaas/saas-cloudflare/observability/operation.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { currentInvocationDiagnostic, identifyInvocation, reportInvocationFault } from "@xsaas/saas-cloudflare/observability/invocation.ts";
import type { InvocationPhase } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";

const ACTION_NAVIGATION_KIND_ATTRIBUTE = "app.action.navigation_kind";
const REDIRECT_NAVIGATION_KIND = "redirect";

const RATE_LIMITED_ERROR_CODE = "RATE_LIMITED";
const INTERNAL_SERVER_ERROR_CODE = "INTERNAL_SERVER_ERROR";

// `handleServerError` runs inside `next()`, where the action span is out of reach. It marks its
// unexpected-error results here, so the middleware can tell them apart from an ActionError.
const unexpectedServerErrors = new WeakMap<ActionServerError, Error>();

export interface ActionServerError {
  code: string;
  message: string;
  // Stable catalog key of keyed ActionErrors, so clients can branch on the
  // error's identity instead of matching localized message text.
  reason?: ActionErrorMessageKey;
  requestId?: string;
  phase?: InvocationPhase;
}

const baseActionClient = createSafeActionClient({
  // With a schema, next-safe-action refuses `.action()` until `.metadata()` names the action.
  defineMetadataSchema: () => actionMetadataSchema,
  handleServerError: resolveServerError,
}).use(({ next }) => runWithFrameworkRequest({ method: "POST", run: next }));

export const actionClient = baseActionClient.use(({ next, metadata }) =>
  withOperationSpan({
    operationId: metadata.operationId ?? metadata.actionName,
    surface: metadata.surface ?? (metadata.operationId ? "public" : "app"),
    transport: "action",
    run: async (span) => {
      identifyInvocation({ operationId: metadata.operationId ?? metadata.actionName });
      let result: Awaited<ReturnType<typeof next>>;

      try {
        result = await next();
      } catch (error) {
        if (isRedirectSignal(error)) {
          span.setAttribute(ACTION_NAVIGATION_KIND_ATTRIBUTE, REDIRECT_NAVIGATION_KIND);
        }

        throw error;
      }

      span.setAttribute(OPERATION_ATTRIBUTES.outcome, getActionOutcome(result));

      if (result.navigationKind) {
        span.setAttribute(ACTION_NAVIGATION_KIND_ATTRIBUTE, result.navigationKind);
      }

      const unexpectedError = result.serverError
        ? unexpectedServerErrors.get(result.serverError)
        : undefined;

      if (unexpectedError) {
        recordOperationError({ span, error: unexpectedError });
      } else if (result.serverError) {
        // Refusals (wrong password, bad token, rate limit) are answers, not faults: no span exception,
        // and `warn` so they do not trip error alerts. The span has the code but not the reason.
        console.warn("Action refused", {
          action: metadata.actionName,
          code: result.serverError.code,
          // A plain-string `ActionError` has no key; its message is developer text, safe to log.
          reason: result.serverError.reason ?? result.serverError.message,
        });
      }

      if (typeof result.validationErrors !== "undefined") {
        result.serverError = {
          code: "INPUT_PARSE_ERROR",
          message: await getValidationErrorMessage(result.validationErrors),
        };
        result.validationErrors = undefined;
      }

      return result;
    },
  }),
);

/** @aiPurpose Normalize localized server failures once. @aiUsage Share between Action boundaries and server-rendered reads; navigation signals are rethrown. */
export async function resolveServerError(error: unknown): Promise<ActionServerError> {
  // Vinext's redirect digest lacks a status, so next-safe-action can mistake it for an error.
  unstable_rethrow(error);
  if (error instanceof Error && error.name === "AbortError") {
    throw error;
  }

  if (error instanceof ActionError) {
    return {
      code: error.code,
      message: error.messageKey
        ? await translateMessage({ key: error.messageKey, params: error.messageParams })
        : error.message,
      reason: error.messageKey,
    };
  }

  if (error instanceof RateLimitError) {
    const t = await getMessages({ module: clientErrorsMessages });
    return {
      code: RATE_LIMITED_ERROR_CODE,
      message: t.rateLimitExceeded({ minutes: Math.ceil(error.retryAfterSeconds / 60) }),
    };
  }

  const unexpectedError = error instanceof Error ? error : new Error("Unexpected server failure.");
  reportInvocationFault({ error: unexpectedError });
  const t = await getMessages({ module: clientErrorsMessages });
  const serverError: ActionServerError = {
    code: INTERNAL_SERVER_ERROR_CODE,
    message: t.unexpected(),
    ...currentInvocationDiagnostic(),
  };
  unexpectedServerErrors.set(serverError, unexpectedError);
  return serverError;
}

async function getValidationErrorMessage(validationErrors: unknown): Promise<string> {
  const messages = collectValidationMessages(validationErrors);
  const tErrors = await getMessages({ module: clientErrorsMessages });

  if (messages.length === 0) {
    return tErrors.invalidInput();
  }

  // Zod messages set via src/lib/validation.ts are stable `Validation.*` keys;
  // translate them here since this runs server-side before the message reaches the
  // client toast. Non-keyed (custom inline) schema messages pass through unchanged.
  const t = await getMessages({ module: clientValidationMessages });
  return messages.map((message) => translateValidationKey(t.format, message)).join(" ");
}

function collectValidationMessages(value: unknown): string[] {
  if (!value || typeof value !== "object") {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectValidationMessages);
  }

  const record = value as Record<string, unknown>;
  const ownErrors = Array.isArray(record._errors)
    ? record._errors.filter((message): message is string => typeof message === "string")
    : [];

  return [
    ...ownErrors,
    ...Object.entries(record)
      .filter(([key]) => key !== "_errors")
      .flatMap(([, child]) => collectValidationMessages(child)),
  ];
}

// Same precedence as next-safe-action's result: a navigation wins, then validation, then a server error.
function getActionOutcome(result: {
  navigationKind?: string;
  validationErrors?: unknown;
  serverError?: ActionServerError;
}): string {
  if (result.navigationKind) {
    return OPERATION_OUTCOME.NAVIGATION;
  }

  if (typeof result.validationErrors !== "undefined") {
    return OPERATION_OUTCOME.INVALID_INPUT;
  }

  if (!result.serverError) {
    return OPERATION_OUTCOME.OK;
  }

  return result.serverError.code;
}
