import "server-only";

import { ORPCError, ValidationError, type AnyProcedure } from "@orpc/server";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { normalizeContractError } from "@xsaas/saas-server/contracts/contract-error.ts";
import { translateMessage, getMessages } from "@xsaas/i18n/translator.ts";
import { clientErrorsMessages, clientValidationMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { DEFAULT_LOCALE, type Locale } from "@xsaas/app/config/i18n/config.ts";
import type { BrowserValidationIssue } from "@xsaas/saas-server/contracts/browser-error.ts";
import { translateValidationKey } from "@xsaas/saas-server/contracts/validation-messages.ts";
import type { OperationContext } from "@xsaas/saas-server/runtime/operation/operation.ts";
import { actionErrorToProblem } from "@xsaas/saas-server/runtime/operation/errors.ts";
import { RateLimitError } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { mapContractError } from "./contract-errors";
import { markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** Keep browser errors compatible with Action feedback without changing machine problem responses. */
export async function mapBrowserProblem({ error, operation, procedure, inputDecode }: {
  error: unknown;
  operation?: OperationContext;
  procedure?: AnyProcedure;
  inputDecode?: boolean;
}) {
  if (error instanceof Error && error.name === "AbortError") {
    throw error;
  }
  const contractFailure = procedure ? mapContractError({ error, procedure, inputDecode }) : undefined;
  const normalized = contractFailure?.error ?? normalizeContractError({ error, operationId: undefined });
  const problem = contractFailure?.problem ?? actionErrorToProblem({ error: normalized });
  markInvocationPhase("error_projection");
  const locale = await operation?.getLocale() ?? DEFAULT_LOCALE;
  const [t, validationIssues] = await Promise.all([
    getMessages({ locale, module: clientErrorsMessages }),
    getBrowserValidationIssues({ error, locale }),
  ]);
  let message: string;
  if (normalized instanceof ActionError) {
    message = normalized.messageKey
      ? await translateMessage({ locale, key: normalized.messageKey, params: normalized.messageParams })
      : normalized.message;
  } else if (normalized instanceof RateLimitError) {
    message = t.rateLimitExceeded({ minutes: Math.ceil(normalized.retryAfterSeconds / 60) });
  } else {
    message = t.unexpected();
  }
  return {
    error: normalized,
    problem: {
      ...problem,
      body: {
        ...problem.body, message,
        ...(normalized instanceof ActionError && normalized.messageKey ? { reason: normalized.messageKey } : {}),
        ...(validationIssues ? { validationIssues } : {}),
      },
    },
  };
}

async function getBrowserValidationIssues({ error, locale }: { error: unknown; locale: Locale }): Promise<BrowserValidationIssue[] | undefined> {
  if (!(error instanceof ORPCError) || error.code !== "BAD_REQUEST" || !(error.cause instanceof ValidationError)) {
    return undefined;
  }
  const t = await getMessages({ locale, module: clientValidationMessages });
  return error.cause.issues.map((issue) => ({
    path: (issue.path ?? []).map((segment) => {
      const key = typeof segment === "object" ? segment.key : segment;
      return typeof key === "number" ? key : String(key);
    }),
    message: translateValidationKey(t.format, issue.message) ?? "",
  }));
}
