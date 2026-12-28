import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import type { SelfSessionView } from "@xsaas/saas-server/modules/account/index.ts";
import type { ApiKeyFeatureAvailability, PublicApiKeySummary } from "@xsaas/saas-server/modules/api-keys/index.ts";
import type { ConnectedApp } from "@xsaas/saas-server/modules/oauth/index.ts";
import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { revokeOAuthGrantSchema } from "@xsaas/saas-server/modules/identity/schemas/oauth.schema.ts";

export const accountContract = {
  getMySessions: browserOperation({ operationId: "getMySessions", serverAction: "sessions", auth: "session", rateLimit: "SETTINGS", rateLimitKey: "user", input: z.void(), output: type<SelfSessionView[]>() }),
  getApiKeys: browserOperation({ operationId: "getApiKeys", serverAction: "account", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: z.void(),
    output: type<{ apiKeys: PublicApiKeySummary[]; featureState: ApiKeyFeatureAvailability }>() }),
  getConnectedApps: browserOperation({ operationId: "getConnectedApps", serverAction: "account", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: z.void(), output: type<ConnectedApp[]>() }),
  revokeConnectedApp: browserOperation({ operationId: "revokeConnectedApp", serverAction: "account", auth: "verified", rateLimit: "SETTINGS", rateLimitKey: "user", input: revokeOAuthGrantSchema, output: type<{ grantId: string }>() }),
};
