import "server-only";

import { API_ERRORS_DOCS_PATH, SITE_URL } from "@xsaas/app/config/constants.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { resolveKeyedProblemDetail } from "@xsaas/saas-server/runtime/operation/error-details.ts";
import type { ProblemFieldError } from "@xsaas/saas-server/runtime/operation/field-errors.ts";
import { rateLimitHeaders } from "@xsaas/saas-server/runtime/operation/rate-limit-headers.ts";
import { RateLimitError, type RateLimitSnapshot } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";
import { currentInvocationDiagnostic, reportInvocationFault } from "@xsaas/saas-cloudflare/observability/invocation.ts";
import { INVOCATION_ID_HEADER, type InvocationPhase } from "@xsaas/saas-server/contracts/invocation-diagnostic.ts";

export const PROBLEM_JSON_CONTENT_TYPE = "application/problem+json";

// Machine clients branch on `code`, never on prose: the `Validation.*`/`Client.*` i18n catalogs
// stay for humans, so nothing here is translated.
const FALLBACK_CODE = "INTERNAL_SERVER_ERROR";
const FALLBACK_STATUS = 500;
const FALLBACK_DETAIL = "An unexpected error occurred.";
const PROBLEM_TYPE_BASE = `${SITE_URL}${API_ERRORS_DOCS_PATH}`;

// The registry every other table and the `/docs/api/errors` page derive from: a code added here
// without a status, title, and detail row is a compile error, and the docs table gains its row.
export const PROBLEM_CODES = [
  "INPUT_PARSE_ERROR",
  "BAD_REQUEST",
  "NOT_AUTHORIZED",
  "FORBIDDEN",
  "NOT_FOUND",
  "CONFLICT",
  "PRECONDITION_FAILED",
  "RATE_LIMITED",
  "PAYLOAD_TOO_LARGE",
  "UNSUPPORTED_MEDIA_TYPE",
  "SERVICE_UNAVAILABLE",
  "notification_invalid_input",
  "notification_target_not_allowed",
  "notification_recipient_unavailable",
  "notification_team_unavailable",
  "notification_not_found",
  "notification_idempotency_conflict",
  "notification_request_expired",
  "notification_snapshot_capacity_exceeded",
  "notification_temporarily_unavailable",
  "EMAIL_INVALID_INPUT",
  "EMAIL_INPUT_INVALID",
  "EMAIL_CURSOR_INVALID",
  "EMAIL_REPLY_ADDRESS_INVALID",
  "EMAIL_NOT_FOUND",
  "EMAIL_RECIPIENT_NOT_FOUND",
  "EMAIL_REQUEST_CONFLICT",
  "EMAIL_RETRY_UNSAFE",
  "EMAIL_REPLY_UNAVAILABLE",
  "EMAIL_CONTENT_EXPIRED",
  "EMAIL_REQUEST_EXPIRED",
  "EMAIL_CONTENT_TOO_LARGE",
  "EMAIL_PARSE_LIMIT",
  "EMAIL_FORBIDDEN",
  "EMAIL_CONTENT_UNAVAILABLE",
  "EMAIL_STORAGE_UNAVAILABLE",
  "EMAIL_FROM_MISSING",
  "EMAIL_SUPPORT_NOT_READY",
  "INTERNAL_SERVER_ERROR",
] as const;

export type ProblemCode = (typeof PROBLEM_CODES)[number];

interface ProblemDefinition {
  status: number;
  title: string;
  /**
   * RFC 9457 wants `detail` human-readable, and the MCP layer puts it straight in front of an
   * agent, so a keyed ActionError resolves to prose here rather than leaking its catalog key.
   */
  detail: string;
}

// The whole catalog in one table: a new failure mode is one entry, and the `/docs/api/errors` page,
// the OpenAPI error responses, and the runtime mapper all read this rather than parallel copies.
export const PROBLEM_BY_CODE: Record<ProblemCode, ProblemDefinition> = {
  INPUT_PARSE_ERROR: {
    status: 400,
    title: "Invalid request",
    detail: "The request failed validation.",
  },
  BAD_REQUEST: {
    status: 400,
    title: "Invalid request",
    detail: "The request is not valid in this context.",
  },
  NOT_AUTHORIZED: {
    status: 401,
    title: "Authentication required",
    detail: "A valid bearer credential is required.",
  },
  FORBIDDEN: {
    status: 403,
    title: "Forbidden",
    detail: "This credential is not allowed to perform this operation.",
  },
  NOT_FOUND: {
    status: 404,
    title: "Not found",
    detail: "The requested resource was not found.",
  },
  CONFLICT: {
    status: 409,
    title: "Conflict",
    detail: "The request conflicts with the current state of the resource.",
  },
  PRECONDITION_FAILED: {
    status: 409,
    title: "Precondition failed",
    detail: "A precondition for this operation was not met.",
  },
  RATE_LIMITED: {
    status: 429,
    title: "Too many requests",
    detail: "Rate limit exceeded.",
  },
  EMAIL_INVALID_INPUT: {
    status: 400,
    title: "Invalid email input",
    detail: "Check the mailbox input and pagination parameters before retrying.",
  },
  EMAIL_INPUT_INVALID: {
    status: 400,
    title: "Invalid email command",
    detail: "Check the email recipient, content and timestamps before retrying.",
  },
  EMAIL_CURSOR_INVALID: {
    status: 400,
    title: "Invalid email cursor",
    detail: "Keep the original filters with the next cursor, or start a new page without a cursor.",
  },
  EMAIL_REPLY_ADDRESS_INVALID: {
    status: 400,
    title: "Invalid reply address",
    detail: "The stored reply address is invalid. Choose another explicit contact method.",
  },
  EMAIL_NOT_FOUND: {
    status: 404,
    title: "Email not found",
    detail: "No email record exists with this id.",
  },
  EMAIL_RECIPIENT_NOT_FOUND: {
    status: 404,
    title: "Email recipient unavailable",
    detail: "The selected user has no eligible verified email address. Choose another recipient.",
  },
  EMAIL_REQUEST_CONFLICT: {
    status: 409,
    title: "Email request conflict",
    detail: "This request key belongs to a different email. Recover the original request using its original parameters.",
  },
  EMAIL_RETRY_UNSAFE: {
    status: 409,
    title: "Email retry refused",
    detail: "This email cannot be safely retried. Inspect its original attempt and receipt before sending a separate message.",
  },
  EMAIL_REPLY_UNAVAILABLE: {
    status: 409,
    title: "Email reply unavailable",
    detail: "This message cannot be replied to from its current state. Inspect the original conversation before starting a new contact.",
  },
  EMAIL_CONTENT_EXPIRED: {
    status: 410,
    title: "Email content expired",
    detail: "The private email content has expired. Its metadata can remain available.",
  },
  EMAIL_REQUEST_EXPIRED: {
    status: 410,
    title: "Email request expired",
    detail: "This request can no longer create an email. Look up its original request key to recover any prior acceptance.",
  },
  EMAIL_CONTENT_TOO_LARGE: {
    status: 413,
    title: "Email content too large",
    detail: "The email exceeds the allowed content size. Reduce the content before retrying.",
  },
  EMAIL_PARSE_LIMIT: {
    status: 413,
    title: "Email parsing limit exceeded",
    detail: "The email exceeds the supported MIME or attachment limits.",
  },
  EMAIL_FORBIDDEN: {
    status: 403,
    title: "Email access forbidden",
    detail: "This caller cannot access the requested email content or event.",
  },
  EMAIL_CONTENT_UNAVAILABLE: {
    status: 503,
    title: "Email content unavailable",
    detail: "The private email content is temporarily unavailable. Preserve the original request key when retrying.",
  },
  EMAIL_STORAGE_UNAVAILABLE: {
    status: 503,
    title: "Email storage unavailable",
    detail: "Private email storage is temporarily unavailable. Preserve the original request key when retrying.",
  },
  EMAIL_FROM_MISSING: {
    status: 503,
    title: "Email sender unavailable",
    detail: "The sender address is not configured. Check email diagnostics before retrying.",
  },
  EMAIL_SUPPORT_NOT_READY: {
    status: 503,
    title: "Support mailbox unavailable",
    detail: "The support mailbox is not ready. Check email diagnostics before retrying.",
  },
  INTERNAL_SERVER_ERROR: {
    status: FALLBACK_STATUS,
    title: "Internal server error",
    detail: FALLBACK_DETAIL,
  },
  PAYLOAD_TOO_LARGE: {
    status: 413,
    title: "Payload too large",
    detail: "The request body exceeds the allowed size. Reduce it before retrying.",
  },
  UNSUPPORTED_MEDIA_TYPE: {
    status: 415,
    title: "Unsupported media type",
    detail: "Send the request using the content type this endpoint accepts.",
  },
  SERVICE_UNAVAILABLE: {
    status: 503,
    title: "Service unavailable",
    detail: "A required service is temporarily unavailable. Retry with the same request key and parameters.",
  },
  notification_invalid_input: {
    status: 400,
    title: "Invalid notification",
    detail: "Check the notification content, recipient and timestamps before retrying.",
  },
  notification_target_not_allowed: {
    status: 400,
    title: "Invalid notification target",
    detail: "Use an allowed business destination or omit the target.",
  },
  notification_recipient_unavailable: {
    status: 404,
    title: "Notification recipient unavailable",
    detail: "The selected user cannot receive this notification. Choose an eligible user.",
  },
  notification_team_unavailable: {
    status: 404,
    title: "Notification team unavailable",
    detail: "The selected team is unavailable. Choose an existing team.",
  },
  notification_not_found: {
    status: 404,
    title: "Notification not found",
    detail: "No notification is available to this caller with that id or request key.",
  },
  notification_idempotency_conflict: {
    status: 409,
    title: "Notification request conflict",
    detail: "This request key belongs to a different notification. Recover it using the original command.",
  },
  notification_request_expired: {
    status: 410,
    title: "Notification request expired",
    detail: "This request can no longer create a notification. Look up its original request key to recover a prior publication.",
  },
  notification_snapshot_capacity_exceeded: {
    status: 422,
    title: "Notification recipient capacity exceeded",
    detail: "The recipient set exceeds the synchronous publication capacity. Choose a smaller recipient set.",
  },
  notification_temporarily_unavailable: {
    status: 503,
    title: "Notification temporarily unavailable",
    detail: "Retry the same command and request key to recover any completed publication.",
  },
};

// An ActionError carries a free-form `code`, so every read of the table above goes through this:
// an unregistered code degrades to the 500 row rather than to `undefined`.
function problemForCode(code: string): ProblemDefinition {
  return (PROBLEM_CODES as readonly string[]).includes(code)
    ? PROBLEM_BY_CODE[code as ProblemCode]
    : PROBLEM_BY_CODE[FALLBACK_CODE];
}

/** RFC 9457 problem details; `code`, `requestId`, `retryAfter`, `errors` are our extensions. */
export interface ProblemDetails {
  type: string;
  title: string;
  status: number;
  code: string;
  detail: string;
  requestId?: string;
  phase?: InvocationPhase;
  retryAfter?: number;
  errors?: ProblemFieldError[];
}

export interface ProblemResult {
  status: number;
  headers: Record<string, string>;
  body: ProblemDetails;
}

interface ActionErrorToProblemParams {
  error: unknown;
  request?: Request;
}

function buildProblem({
  code,
  detail,
  status,
  requestId,
  retryAfterSeconds,
  quota,
}: {
  code: string;
  detail: string;
  status: number;
  requestId?: string;
  retryAfterSeconds?: number;
  quota?: RateLimitSnapshot;
}): ProblemResult {
  const headers: Record<string, string> = { "content-type": PROBLEM_JSON_CONTENT_TYPE };
  const phase = currentInvocationDiagnostic()?.phase;
  if (requestId) {
    headers[INVOCATION_ID_HEADER] = requestId;
  }

  if (retryAfterSeconds !== undefined) {
    headers["retry-after"] = String(retryAfterSeconds);
  }

  if (quota) {
    Object.assign(headers, rateLimitHeaders(quota));
  }

  return {
    status,
    headers,
    body: {
      type: `${PROBLEM_TYPE_BASE}#${code}`,
      title: problemForCode(code).title,
      status,
      code,
      detail,
      ...(requestId ? { requestId } : {}),
      ...(phase ? { phase } : {}),
      ...(retryAfterSeconds === undefined ? {} : { retryAfter: retryAfterSeconds }),
    },
  };
}

export function actionErrorToProblem({ error, request }: ActionErrorToProblemParams): ProblemResult {
  const requestId = currentInvocationDiagnostic()?.requestId ?? request?.headers.get("cf-ray") ?? undefined;

  if (error instanceof RateLimitError) {
    return buildProblem({
      code: "RATE_LIMITED",
      detail: PROBLEM_BY_CODE.RATE_LIMITED.detail,
      status: PROBLEM_BY_CODE.RATE_LIMITED.status,
      requestId,
      retryAfterSeconds: error.retryAfterSeconds,
      quota: error.quota,
    });
  }

  if (error instanceof ActionError) {
    return buildProblem({
      code: error.code,
      // Inline messages are author-written prose and pass through. A keyed error carries a catalog
      // key, which must never reach this contractually human-readable field, so it resolves to the
      // reason's own untranslated prose — falling back to the per-code sentence when unlisted.
      detail: error.messageKey
        ? resolveKeyedProblemDetail({
            messageKey: error.messageKey,
            messageParams: error.messageParams,
          }) ?? problemForCode(error.code).detail
        : error.message,
      status: problemForCode(error.code).status,
      requestId,
    });
  }

  reportInvocationFault({ error, requestId });

  return buildProblem({
    code: FALLBACK_CODE,
    detail: FALLBACK_DETAIL,
    status: FALLBACK_STATUS,
    requestId,
  });
}

export function toProblemResponse(problem: ProblemResult): Response {
  return new Response(JSON.stringify(problem.body), {
    status: problem.status,
    headers: problem.headers,
  });
}
