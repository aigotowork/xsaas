/** @aiPurpose Declare private HTTP reads that hydrate browser identity and live configuration. */
import { type } from "@orpc/contract";

import type { PublicConfig } from "../configuration.ts";
import { SESSION_NO_STORE_CACHE_CONTROL } from "@xsaas/saas-server/runtime/policy/cache/cache-control.ts";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { browserSessionSchema } from "@xsaas/saas-server/modules/api/schemas/browser-bootstrap.schema.ts";

/** @aiPurpose Keep bootstrap HTTP separate from public APIs and browser Actions. @aiUsage Bind through bootstrapRouter and consume through the private HTTP client. */
export const bootstrapContract = {
  getBrowserSession: browserOperation({
    operationId: "getBrowserSession",
    method: "GET",
    path: "/api/get-session",
    serverAction: false,
    auth: "none",
    rateLimit: "GET_SESSION_API",
    rateLimitKey: "ip",
    http: { cacheControl: SESSION_NO_STORE_CACHE_CONTROL },
    input: z.object({}),
    output: browserSessionSchema,
  }),
  getPublicConfig: browserOperation({
    operationId: "getPublicConfig",
    method: "GET",
    path: "/api/public-config",
    serverAction: false,
    auth: "none",
    http: { cacheControl: SESSION_NO_STORE_CACHE_CONTROL },
    input: z.object({}),
    output: type<PublicConfig>(),
  }),
};
