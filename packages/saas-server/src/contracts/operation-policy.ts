import type { RATE_LIMITS, RateLimitConfig } from "@xsaas/saas-cloudflare/runtime/with-rate-limit.ts";

export interface OperationActionPolicy {
  /** Generated framework Action module, or false to omit that transport. */
  serverAction: string | false;
  /** Omit only the browser Action-envelope convenience export; native RPC remains available. */
  browserAction?: false;
}

export interface OperationRateLimitPolicy {
  rateLimit?: keyof typeof RATE_LIMITS | Omit<RateLimitConfig, "clientIp" | "userIdentifier" | "resetOnSuccess">;
  rateLimitKey?: "ip" | "user" | "user-or-ip";
}

export interface OperationHttpPolicy {
  maxBodyBytes?: number;
  /** RPC accepts native multipart uploads as well as its JSON envelope. */
  bodyType?: "json" | "rpc";
  sameOrigin?: "required" | "when-present";
  rejectAuthorization?: boolean;
  cacheControl?: string;
}
