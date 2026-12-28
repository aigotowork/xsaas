import "server-only";
import { getServerConfig } from "@xsaas/app/config/server.ts";
import { R2_ORPHAN_SWEEP_ENABLED } from "@xsaas/saas-server/runtime/policy/retention.ts";
import { createSchedulerWorker, createScheduledJobRunner, claimPacedRun, type SchedulerWorker, type ScheduledJobRunner, type SchedulerMaintenance } from "@xsaas/saas-server/modules/scheduler/index.ts";
import type { EmailService } from "@xsaas/saas-server/modules/email/index.ts";
import { isApplicationBillingEnabled } from "../billing/application";

const ANALYTICS_SOURCE_RECOVERY_LIMIT = 50;
declare const __SCHEDULER_MAX_RETRIES__: number | undefined;

/** Queue handlers resolve only the domain used by the current message. */
export function createApplicationScheduledJobRunner(): ScheduledJobRunner {
  return createScheduledJobRunner({
    createEmail,
    billingCancel: async (input) => {
      const { createApplicationTeamBillingAdministration } = await import("../teams/billing");
      return createApplicationTeamBillingAdministration().cancelTeamSubscriptionAsAdmin(input);
    },
    cmsPublish: async (input) => {
      const { createApplicationCmsPublishingService } = await import("../cms/authoring/publishing");
      return createApplicationCmsPublishingService().publishScheduledCmsEntryIfDue(input);
    },
    cmsRepurge: async (input) => {
      const [{ createApplicationCmsCacheService }, { getKnownCmsCollectionSlug }] = await Promise.all([
        import("../cms/cache"), import("@xsaas/saas-server/modules/cms/configuration/index.ts"),
      ]);
      return createApplicationCmsCacheService().repurgeCmsCaches({
        ...input,
        entries: input.entries.map(({ collection, slug }) => ({ collection: getKnownCmsCollectionSlug(collection), slug })),
      });
    },
    analyticsDeliver: async (input) => {
      const { createApplicationAnalytics } = await import("../analytics/index");
      return createApplicationAnalytics().delivery.deliver(input);
    },
    refreshTeamSessions: async (teamId) => {
    const { createApplicationSessionLifecycle } = await import("../identity/session-lifecycle");
      return createApplicationSessionLifecycle().refreshTeamMemberSessions(teamId);
    },
  });
}

/** Creates a task graph inside runWithDataCache; no request/session is retained at isolate scope. */
export function createApplicationSchedulerWorker({ env }: { env: Env }): SchedulerWorker {
  const runner = createApplicationScheduledJobRunner();
  const maintenance: SchedulerMaintenance = {
    purgeAuthRecords: async ({ now }) => {
      const { createApplicationAuthMaintenance } = await import("../identity/auth");
      return createApplicationAuthMaintenance().purgeAuthRecords({ now });
    },
    get recoverTrialReservations() {
      if (!isApplicationBillingEnabled()) {
        return undefined;
      }
      return async ({ now }: { now: Date }) => {
        const { createApplicationTeamTrialService } = await import("../teams/trials");
        return (await createApplicationTeamTrialService({ now: now.getTime() })).settleStaleTrialReservations({ now });
      };
    },
    recoverBillingFulfillment: async ({ now }) => {
      const { createApplicationBillingMaintenance } = await import("../billing/index");
      const billing = createApplicationBillingMaintenance({ now });
      await billing.recoverPayments();
      await billing.ensureDueGrants();
    },
    recoverAnalyticsDelivery: async ({ now }) => {
      const { createApplicationAnalytics } = await import("../analytics/index");
      return createApplicationAnalytics().delivery.recover({ now });
    },
    recoverAnalyticsSources: async ({ now }) => {
      if (!getServerConfig().analytics.serverEnabled) {
        return;
      }
      const { createApplicationCommerceAnalytics } = await import("../analytics/commerce");
      return createApplicationCommerceAnalytics().recovery.recover({ now, limit: ANALYTICS_SOURCE_RECOVERY_LIMIT });
    },
    recoverPromotionOnboarding: async ({ now }) => {
      const { createApplicationPromotionMaintenance } = await import("../promotion/maintenance");
      return createApplicationPromotionMaintenance({ now }).recoverOnboarding();
    },
    recoverPromotionRewards: async ({ now }) => {
      const { createApplicationPromotionMaintenance } = await import("../promotion/maintenance");
      return createApplicationPromotionMaintenance({ now }).recoverRewards();
    },
    recoverPromotionPayments: async ({ now }) => {
      const { createApplicationPromotionMaintenance } = await import("../promotion/maintenance");
      return createApplicationPromotionMaintenance({ now }).recoverReferralPayments();
    },
    pruneOAuthApps: async ({ now }) => {
      const { createApplicationOAuthService } = await import("../identity/oauth");
      return createApplicationOAuthService({ now: () => now }).pruneExpiredUnverifiedCimdOAuthApps();
    },
    purgeOAuthData: async ({ now }) => {
      const { createApplicationOAuthService } = await import("../identity/oauth");
      return createApplicationOAuthService({ now: () => now }).purgeExpiredOAuthData();
    },
    renewOAuthClients: async ({ now }) => {
      const { createApplicationOAuthService } = await import("../identity/oauth");
      return createApplicationOAuthService({ now: () => now }).renewVerifiedOAuthClients();
    },
    retainNotifications: async () => {
      const { createApplicationNotificationService } = await import("../communications/notifications");
      return createApplicationNotificationService().maintenance.cleanupExpired();
    },
    purgeApiKeys: async ({ now }) => {
      const { createApplicationRetentionService } = await import("./retention");
      return createApplicationRetentionService().purgeExpiredApiKeys({ now });
    },
    purgeTeamInvitations: async ({ now }) => {
      const { createApplicationRetentionService } = await import("./retention");
      return createApplicationRetentionService().purgeExpiredTeamInvitations({ now });
    },
    purgeCmsVersions: async () => {
      const { createApplicationRetentionService } = await import("./retention");
      return createApplicationRetentionService().purgeExcessCmsEntryVersions();
    },
    ...(env.R2_BUCKET && R2_ORPHAN_SWEEP_ENABLED ? {
      purgeOrphanedObjects: async ({ now }: { now: Date }) => {
        const { createApplicationRetentionService } = await import("./retention");
        return createApplicationRetentionService().purgeOrphanedR2Objects({ now });
      },
    } : {}),
  };
  return createSchedulerWorker({
    dispatch: async (input) => {
      const { createApplicationSchedulerService } = await import("./index");
      return createApplicationSchedulerService().dispatchScheduledJobsToQueue(input);
    },
    runJob: runner.runScheduledJob,
    createEmail,
    claimPacedRun: (input) => claimPacedRun({ ...input, kv: env.KV_STORE }),
    maintenance,
    now: () => new Date(),
    ...(typeof __SCHEDULER_MAX_RETRIES__ === "number" ? { maxRetries: __SCHEDULER_MAX_RETRIES__ } : {}),
  });
}

async function createEmail(): Promise<Pick<EmailService, "worker" | "events" | "maintenance">> {
  const { createApplicationEmailService } = await import("../communications/email");
  return createApplicationEmailService();
}
