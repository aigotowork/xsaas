import type { TableMetadata } from "./types";

export const analyticsDictionary = {
  analyticsContextTable: {
    source: "packages/saas-server/src/modules/analytics/storage/analytics-schema.ts; packages/saas-server/src/modules/analytics/server/context.ts; packages/saas-server/src/modules/analytics/server/maintenance.ts",
    columns: {
      id: "id", token: "analyticsToken", userId: { message: "userId", references: "user.id" },
      clientId: "analyticsClientId", sessionId: "analyticsSessionId", consentRevision: "analyticsConsentRevision",
      capturedAt: { message: "analyticsCapturedAt", format: "unixMilliseconds" },
      expiresAt: { message: "analyticsContextExpires", format: "unixMilliseconds" },
      revokedAt: { message: "analyticsRevoked", format: "unixMilliseconds" },
      purgeAt: { message: "analyticsPurge", format: "unixMilliseconds" },
    },
  },
  analyticsOutboxTable: {
    source: "packages/saas-server/src/modules/analytics/storage/analytics-schema.ts; packages/saas-server/src/modules/analytics/server/producer.ts; packages/saas-server/src/modules/analytics/server/sender.ts; packages/saas-server/src/modules/analytics/server/maintenance.ts",
    columns: {
      id: "id", sourceKey: "analyticsSourceKey", eventName: "analyticsEventName",
      event: { message: "analyticsEvent", format: "json" }, sourceSurface: "analyticsSurface",
      contextId: { message: "analyticsContext", references: "analytics_context.id" },
      consentRevision: "analyticsConsentRevision",
      occurredAt: { message: "analyticsOccurred", format: "unixMilliseconds" },
      createdAt: { message: "createdAt", format: "unixMilliseconds" },
      updatedAt: { message: "updatedAt", format: "unixMilliseconds" },
      mappingVersion: "analyticsMapping", state: "analyticsState", reason: "analyticsReason", attempts: "analyticsAttempts",
      nextAttemptAt: { message: "analyticsNext", format: "unixMilliseconds" },
      dispatchAfter: { message: "analyticsDispatch", format: "unixMilliseconds" },
      claimToken: "analyticsClaim",
      claimUntil: { message: "analyticsClaimUntil", format: "unixMilliseconds" },
      diagnosticUntil: { message: "analyticsDiagnostic", format: "unixMilliseconds" },
      purgeAt: { message: "analyticsPurge", format: "unixMilliseconds" },
    },
  },
  analyticsSourceContextTable: {
    source: "packages/saas-server/src/modules/analytics/storage/analytics-schema.ts; packages/saas-server/src/modules/analytics/server/context.ts; packages/saas-server/src/modules/analytics/server/maintenance.ts",
    columns: {
      id: "id", sourceKey: "analyticsSourceKey",
      contextId: { message: "analyticsContext", references: "analytics_context.id" },
      expiresAt: { message: "analyticsContextExpires", format: "unixMilliseconds" },
    },
  },
} satisfies Record<string, TableMetadata>;
