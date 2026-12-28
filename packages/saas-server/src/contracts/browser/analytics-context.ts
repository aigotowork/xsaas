import { type } from "@orpc/contract";
import { browserOperation } from "@xsaas/saas-server/contracts/browser-operation.ts";
import { analyticsContextRevokeSchema, analyticsContextSyncSchema } from "@xsaas/saas-server/contracts/schemas/analytics-context.schema.ts";

export const analyticsContextContract = {
  syncAnalyticsContext: browserOperation({ operationId: "syncAnalyticsContext", serverAction: "analytics-context", browserAction: false, auth: "none", rateLimit: "ANALYTICS_CONTEXT_SYNC", input: analyticsContextSyncSchema, output: type<{ contextId: string | null }>() }),
  revokeAnalyticsContext: browserOperation({ operationId: "revokeAnalyticsContext", serverAction: "analytics-context", browserAction: false, auth: "none", input: analyticsContextRevokeSchema, output: type<{ revoked: true }>() }),
};
