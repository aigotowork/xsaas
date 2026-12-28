import type { BrowserOperationPolicy } from "./browser-operation";
import type { PublicOperationPolicy } from "./public-operation";
import type { AdminOperationPolicy } from "./admin-operation";
import { API_BASE_PATH, SERVER_ACTION_BODY_SIZE_LIMIT } from "./policy.ts";

export const BROWSER_RPC_BASE_PATH = `${API_BASE_PATH}/browser/operations`;

type ProjectablePolicy = BrowserOperationPolicy | PublicOperationPolicy | AdminOperationPolicy;

/** Select cookie HTTP from the existing browser admission, never from bearer scopes. */
export function isBrowserHttpOperation(policy: ProjectablePolicy): boolean {
  return typeof policy.serverAction === "string" || ("sessionAuth" in policy && policy.sessionAuth !== undefined)
    || ("browserHttp" in policy && policy.browserHttp === true);
}

/** Keep cookie admission independent of the operation's machine credential policy. */
export function projectBrowserHttpPolicy(policy: ProjectablePolicy): BrowserOperationPolicy {
  if (!isBrowserHttpOperation(policy)) {
    throw new Error("Cookie HTTP requires explicit browser admission.");
  }
  const auth = policy.auth === "bearer"
    ? "sessionAuth" in policy && policy.sessionAuth === "verified" ? "verified" : "session"
    : policy.auth;
  if (policy.auth === "bearer" && !("sessionAuth" in policy && policy.sessionAuth)) {
    throw new Error("A bearer operation requires explicit sessionAuth for cookie HTTP.");
  }
  const declaredBodyLimit = "http" in policy ? policy.http?.maxBodyBytes : undefined;
  return {
    auth,
    serverAction: policy.serverAction,
    rateLimit: policy.rateLimit,
    rateLimitKey: policy.rateLimitKey,
    ...("capability" in policy ? { capability: policy.capability } : {}),
    http: {
      sameOrigin: "required",
      rejectAuthorization: true,
      cacheControl: "private, no-store",
      maxBodyBytes: Math.min(SERVER_ACTION_BODY_SIZE_LIMIT, declaredBodyLimit ?? SERVER_ACTION_BODY_SIZE_LIMIT),
      bodyType: "rpc",
    },
  };
}
