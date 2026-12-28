/** @aiPurpose Enforce HTTP-only admission before native operation body decoding. */
import "server-only";

import type { OperationHttpPolicy } from "@xsaas/saas-server/contracts/operation-policy.ts";
import { ActionError } from "@xsaas/saas-server/contracts/action-error.ts";
import { readBoundedRequestBody } from "@xsaas/saas-server/runtime/utils/http/bounded-request-body.ts";
import { markInvocationPhase } from "@xsaas/saas-cloudflare/observability/invocation.ts";

/** HTTP-only admission runs before native body decoding; Actions retain their own transport checks. */
export async function enforceHttpRequestPolicy({ request, policy }: {
  request: Request;
  policy?: OperationHttpPolicy;
}): Promise<void> {
  markInvocationPhase("policy");
  if (!policy) {
    return;
  }
  if (policy.rejectAuthorization && request.headers.has("authorization")) {
    throw new ActionError("INPUT_PARSE_ERROR", "This endpoint does not accept bearer authorization.");
  }
  if (policy.sameOrigin) {
    enforceSameOrigin({ request, sameOrigin: policy.sameOrigin });
  }
  if (policy.maxBodyBytes !== undefined) {
    await enforceRequestBody({ request, maxBodyBytes: policy.maxBodyBytes, bodyType: policy.bodyType });
  }
}

function enforceSameOrigin({ request, sameOrigin }: { request: Request; sameOrigin: OperationHttpPolicy["sameOrigin"] }): void {
  const origin = request.headers.get("origin");
  const requestOrigin = new URL(request.url).origin;
  const requiresOrigin = sameOrigin === "required" || request.headers.has("cookie");
  if ((requiresOrigin && origin !== requestOrigin)
    || (origin !== null && origin !== requestOrigin)
    || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ActionError("FORBIDDEN", "A same-origin request is required.");
  }
}

async function enforceRequestBody({ request, maxBodyBytes, bodyType }: { request: Request; maxBodyBytes: number; bodyType?: OperationHttpPolicy["bodyType"] }): Promise<void> {
  markInvocationPhase("body");
  const mediaType = request.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
  const isMultipart = bodyType === "rpc" && mediaType === "multipart/form-data";
  if (mediaType !== "application/json" && !isMultipart) {
    throw new ActionError("UNSUPPORTED_MEDIA_TYPE", "Expected application/json.");
  }
  const body = await readBoundedRequestBody({ request, maxBytes: maxBodyBytes });
  if (body.exceededLimit) {
    throw new ActionError("PAYLOAD_TOO_LARGE", "The request body exceeds the operation limit.");
  }
  if (body.text === null && !isMultipart) {
    throw new ActionError("INPUT_PARSE_ERROR", "The body must be valid UTF-8.");
  }
}
