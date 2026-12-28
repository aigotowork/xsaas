/** @aiPurpose Bounds attribution metadata accepted from the consented Google tag. */
import { ANALYTICS_LIMITS } from "@xsaas/saas-server/modules/analytics/index.ts";
import { maxString, z, validationKey } from "@xsaas/saas-server/contracts/validation.ts";

export const analyticsContextTokenSchema = maxString(64).regex(/^[a-f0-9]{64}$/, validationKey("invalidString"));

export const analyticsContextSyncSchema = z.object({
  contextToken: analyticsContextTokenSchema,
  clientId: maxString(ANALYTICS_LIMITS.clientId).regex(/^[A-Za-z0-9._-]+$/, validationKey("invalidString")),
  sessionId: (maxString(20).regex(/^[0-9]{1,20}$/, validationKey("invalidString"))).optional(),
  consentRevision: maxString(100).regex(/^[A-Za-z0-9_-]{1,100}$/, validationKey("invalidString")),
});
export const analyticsContextRevokeSchema = z.object({ contextToken: analyticsContextTokenSchema.optional() });
export type AnalyticsContextSyncInput = z.output<typeof analyticsContextSyncSchema>;
