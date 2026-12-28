import type { CmsCachePurgeOutcome } from "@xsaas/saas-server/runtime/policy/cache/cache-purge.ts";
import type { EmailService } from "@xsaas/saas-server/modules/email/index.ts";
import type { CmsRepurgeTarget, ScheduledJobType, ScheduledQueueMessage, ScheduledQueueMessageFor } from "./jobs";
import type { CloudflareQueuePreviewMessage, ScheduledJobRunner, SchedulerService } from "./contracts";
import type { ScheduledJobRecord } from "./model";
import type { SchedulerRepo } from "@xsaas/saas-server/modules/scheduler/repository/index.ts";
import type { ClaimPacedRunInput } from "./paced-run";

export interface SchedulerQueuePort {
  // Producers carry the same type/payload parameter through to Queue acceptance; receipts are unused.
  send<T extends ScheduledJobType>(body: ScheduledQueueMessageFor<T>, options?: { delaySeconds?: number }): Promise<unknown>;
  sendBatch(messages: Iterable<{ body: ScheduledQueueMessage; delaySeconds?: number }>): Promise<unknown>;
}

export interface SchedulerDependencies {
  repo: Pick<SchedulerRepo, "deleteByDedupe" | "upsert" | "listDue" | "deleteDispatched">;
  queue: SchedulerQueuePort;
  now(): Date;
  createDedupeKey(): string;
}

export interface ScheduledJobPorts {
  billingCancel(input: { teamId: string; subscriptionId: string; reason: string }): Promise<unknown>;
  cmsPublish(input: { entryId: string; planRevision?: number; scheduledAt?: string }): Promise<unknown>;
  // The CMS adapter validates collection names; the runner retries an actual purge failure.
  cmsRepurge(input: CmsRepurgeTarget): Promise<CmsCachePurgeOutcome>;
  createEmail(): Promise<Pick<EmailService, "worker" | "events" | "maintenance">>;
  analyticsDeliver(input: { recordId: string }): Promise<unknown>;
  refreshTeamSessions(teamId: string): Promise<unknown>;
}

export interface MaintenanceRun { now: Date }
export type MaintenanceOperation = (input: MaintenanceRun) => Promise<unknown>;

export interface SchedulerMaintenance {
  purgeAuthRecords: MaintenanceOperation;
  recoverTrialReservations?: MaintenanceOperation;
  recoverBillingFulfillment: MaintenanceOperation;
  recoverAnalyticsDelivery: MaintenanceOperation;
  recoverAnalyticsSources: MaintenanceOperation;
  recoverPromotionOnboarding: MaintenanceOperation;
  recoverPromotionRewards: MaintenanceOperation;
  recoverPromotionPayments: MaintenanceOperation;
  pruneOAuthApps: MaintenanceOperation;
  purgeOAuthData: MaintenanceOperation;
  renewOAuthClients: MaintenanceOperation;
  retainNotifications: MaintenanceOperation;
  purgeApiKeys: MaintenanceOperation;
  purgeTeamInvitations: MaintenanceOperation;
  purgeCmsVersions: MaintenanceOperation;
  purgeOrphanedObjects?: MaintenanceOperation;
}

export interface SchedulerWorkerDependencies {
  dispatch: SchedulerService["dispatchScheduledJobsToQueue"];
  runJob: ScheduledJobRunner["runScheduledJob"];
  createEmail: ScheduledJobPorts["createEmail"];
  claimPacedRun(input: ClaimPacedRunInput): Promise<boolean>;
  maintenance: SchedulerMaintenance;
  now(): Date;
  maxRetries?: number;
}

export interface SchedulerDiagnosticsDependencies {
  queueName: string;
  listJobs(): Promise<ScheduledJobRecord[]>;
  metrics?: () => Promise<{ backlogBytes: number; backlogCount: number; oldestMessageTimestamp?: Date }>;
  missingPreviewConfig: string[];
  preview(input: { queueName: string; limit: number }): Promise<{ queueId: string; messages: CloudflareQueuePreviewMessage[] } | null>;
  errorMessage(input: { error: unknown; fallback: string }): string;
}

