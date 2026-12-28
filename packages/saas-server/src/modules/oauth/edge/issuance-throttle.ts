import "server-only";

import type { ApiRateLimitName } from "@xsaas/saas-server/runtime/http/middleware/rate-limit.ts";
import { OAUTH_OPEN_DCR_ENABLED, OAUTH_REGISTER_PATH, OAUTH_TOKEN_PATH } from "@xsaas/app/config/constants.ts";

// Registration and token issuance are charged *before* the provider handles the request: a
// response-side check would still let an attacker allocate provider KV records before receiving the
// 429. Token forms are inspected only to derive a stable digest; raw credentials never enter
// limiter keys or logs, and RFC 7009 revocation requests bypass issuance throttling entirely.

type IssuanceEndpoint = "dcr" | "token";

interface IssuanceThrottlePlan {
  endpoint: IssuanceEndpoint;
  policies: Array<{ rateLimit: ApiRateLimitName; userIdentifier: string }>;
}

export const ISSUANCE_FAILURE_LOG: Record<IssuanceEndpoint, string> = {
  dcr: "OAuth DCR rate limiting failed",
  token: "OAuth token rate limiting failed",
};

// Application provider options use these same endpoint constants and registration switch.
// Disabled DCR has no provider endpoint and therefore no issuance charge.
const THROTTLED_ISSUANCE_PATHS = new Map<string, IssuanceEndpoint>([
  ...(OAUTH_OPEN_DCR_ENABLED
    ? [[OAUTH_REGISTER_PATH, "dcr"] as const]
    : []),
  [OAUTH_TOKEN_PATH, "token"],
]);

async function inspectTokenIdentity(request: Request) {
  try {
    const { inspectOAuthTokenRateLimitIdentity } = await import("../protocol/token-rate-limit");

    return await inspectOAuthTokenRateLimitIdentity(request);
  } catch (error) {
    // Classification is part of the soft limiter, not OAuth correctness. If it fails, preserve
    // token issuance and revocation rather than letting an auxiliary control take auth down.
    console.error("OAuth token rate limit classification failed", error);
    return null;
  }
}

/** The buckets this request must clear before the provider sees it, or null for no throttling. */
export async function resolveIssuanceThrottlePlan({
  pathname,
  request,
  clientIp,
}: {
  pathname: string;
  request: Request;
  clientIp: string;
}): Promise<IssuanceThrottlePlan | null> {
  const endpoint = THROTTLED_ISSUANCE_PATHS.get(pathname);

  if (!endpoint) {
    return null;
  }

  if (endpoint === "dcr") {
    return { endpoint, policies: [{ rateLimit: "OAUTH_DCR", userIdentifier: clientIp }] };
  }

  const inspection = await inspectTokenIdentity(request);
  if (!inspection || inspection.isRevocationRequest) {
    return null;
  }

  return {
    endpoint,
    policies: [
      { rateLimit: "OAUTH_TOKEN_IP", userIdentifier: clientIp },
      ...(inspection.fingerprint
        ? [{ rateLimit: "OAUTH_TOKEN_IDENTITY" as const, userIdentifier: inspection.fingerprint }]
        : []),
    ],
  };
}
