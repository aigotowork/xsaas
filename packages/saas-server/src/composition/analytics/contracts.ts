/** @aiPurpose Declare request-scoped analytics composition and its trusted attribution readers. */
import type { AccountWorkspaceAnalytics } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/contracts.ts";
import type { AccountWorkspaceAttribution } from "@xsaas/saas-server/modules/analytics/producers/account-workspace/facts.ts";
import type { AnalyticsContexts, AnalyticsService } from "@xsaas/saas-server/modules/analytics/server/contracts.ts";
import type { CurrentSession } from "@xsaas/saas-server/contracts/types.ts";

/** @aiPurpose Carry trusted boundary facts. @aiUsage Explicit headers never use framework cookies or infer a session identity. */
export interface AnalyticsRequestInput {
  userId: string | null;
  headers?: Headers;
}

/** @aiPurpose Read optional Web attribution without changing a successful operation. @aiUsage Browser boundaries only; machine services receive explicit attribution. */
export interface AnalyticsRequestAttribution {
  readContext(input: AnalyticsRequestInput): Promise<string | null>;
  readAccountWorkspaceAttribution(input: AnalyticsRequestInput): Promise<AccountWorkspaceAttribution>;
  readActionAttribution(): Promise<AccountWorkspaceAttribution>;
}

/** @aiPurpose Require all request readers explicitly. @aiUsage Only the application supplies framework cookie/session access. */
export interface AnalyticsRequestDependencies {
  contexts: Pick<AnalyticsContexts, "getId">;
  readCookie(): Promise<string | null>;
  readActionSession(): Promise<Pick<CurrentSession, "kind" | "userId"> | null>;
}

/** @aiPurpose Share one lazy analytics store across attribution and committed fact projection. @aiUsage Create per request or task and never retain globally. */
export interface ApplicationAnalyticsService extends AnalyticsService {
  accountWorkspace: AccountWorkspaceAnalytics;
}

/** @aiPurpose Add framework request readers at browser boundaries only. */
export interface ApplicationAnalytics extends ApplicationAnalyticsService {
  request: AnalyticsRequestAttribution;
}
