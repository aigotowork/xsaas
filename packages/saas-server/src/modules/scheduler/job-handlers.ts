import "server-only";
import { hasCmsCachePurgeFailed } from "@xsaas/saas-server/modules/cms/cache/cms-cache-purge-report.ts";

import { SCHEDULED_JOB_TYPES, billingCancelSubscriptionJobPayloadSchema, cmsPublishEntryJobPayloadSchema, cmsRepurgeJobPayloadSchema, emailSendJobPayloadSchema, emailWorkJobPayloadSchema, analyticsDeliverJobPayloadSchema, teamSessionsRefreshJobPayloadSchema, type ScheduledQueueMessage } from "./jobs";
import type { ScheduledJobRunner } from "./contracts";
import type { ScheduledJobPorts } from "./ports";

// The queue payload carries ids only, so the staff reason cannot travel with it. Stripe records
// this instead, and the ban event itself holds the reason a person wrote.
const BAN_CANCEL_RETRY_REASON = "Cancelled by staff (retry of a cancellation that failed inline)";

export function createScheduledJobRunner(ports: ScheduledJobPorts): ScheduledJobRunner {
  return { runScheduledJob };

  async function runScheduledJob(message: ScheduledQueueMessage & { queueMessageId?: string }): Promise<void> {
    switch (message.type) {
      case SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION: {
        const payload = billingCancelSubscriptionJobPayloadSchema.parse(message.payload);

        await ports.billingCancel({
          teamId: payload.teamId,
          subscriptionId: payload.subscriptionId,
          reason: BAN_CANCEL_RETRY_REASON,
        });
        return;
      }
      case SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY: {
        const payload = cmsPublishEntryJobPayloadSchema.parse(message.payload);

        await ports.cmsPublish({
          entryId: payload.entryId,
          planRevision: payload.planRevision,
          scheduledAt: payload.scheduledAt,
        });
        return;
      }
      case SCHEDULED_JOB_TYPES.CMS_REPURGE: {
        const payload = cmsRepurgeJobPayloadSchema.parse(message.payload);

        const outcome = await ports.cmsRepurge(payload);
        // Missing configuration cannot heal on retry; an actual purge failure can.
        if (hasCmsCachePurgeFailed(outcome)) {
          throw new Error(`CMS repurge failed: ${JSON.stringify(outcome)}`);
        }
        return;
      }
      case SCHEDULED_JOB_TYPES.EMAIL_SEND: {
        const payload = emailSendJobPayloadSchema.parse(message.payload);

        if (!message.queueMessageId) {
          throw new Error("Legacy email requires its stable Queue message ID");
        }
        await (await ports.createEmail()).worker.acceptLegacyEmail({ payload, queueMessageId: message.queueMessageId, requestedAt: message.runAt });
        return;
      }
      case SCHEDULED_JOB_TYPES.EMAIL_PARSE: {
        const payload = emailWorkJobPayloadSchema.parse(message.payload);
        await (await ports.createEmail()).worker.parseInboundEmail(payload);
        return;
      }
      case SCHEDULED_JOB_TYPES.EMAIL_DISPATCH: {
        const payload = emailWorkJobPayloadSchema.parse(message.payload);
        await (await ports.createEmail()).worker.dispatchEmail(payload);
        return;
      }
      case SCHEDULED_JOB_TYPES.ANALYTICS_DELIVER: {
        const payload = analyticsDeliverJobPayloadSchema.parse(message.payload);
        await ports.analyticsDeliver({ recordId: payload.recordId });
        return;
      }
      case SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH: {
        const payload = teamSessionsRefreshJobPayloadSchema.parse(message.payload);

        await ports.refreshTeamSessions(payload.teamId);
        return;
      }
    }

    throw new Error("Unknown scheduled job type");
  }
}
