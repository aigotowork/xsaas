import type { EmailSendJobPayload } from "@xsaas/saas-server/modules/email/transactional-payload.ts";
export { emailSendJobPayloadSchema, EMAIL_TEMPLATE_TYPES } from "@xsaas/saas-server/modules/email/transactional-payload.ts";
import { idField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { timestampString, z } from "@xsaas/saas-server/contracts/validation.ts";
import { cmsNavigationKeys } from "@xsaas/app/config/cms-collections.ts";
import { SLUG_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import { CMS_ENTRY_CHANGE_VALUES, CMS_ENTRY_CHANGES, CMS_INVALIDATION_SCOPE_VALUES } from "@xsaas/saas-server/modules/cms/model/index.ts";

export const SCHEDULED_JOB_TYPES = {
  BILLING_CANCEL_SUBSCRIPTION: "billing.cancel-subscription",
  CMS_PUBLISH_ENTRY: "cms.publish-entry",
  // The value keeps its first name, so a message queued by the previous deploy still routes here.
  CMS_REPURGE: "cms.repurge-entries",
  EMAIL_SEND: "email.send",
  EMAIL_PARSE: "email.parse",
  EMAIL_DISPATCH: "email.dispatch",
  ANALYTICS_DELIVER: "analytics.deliver",
  TEAM_SESSIONS_REFRESH: "team.sessions-refresh",
} as const;

export type ScheduledJobType = typeof SCHEDULED_JOB_TYPES[keyof typeof SCHEDULED_JOB_TYPES];

const nonEmptyString = z.string().min(1);

export const cmsPublishEntryJobPayloadSchema = z.object({
  entryId: idField(),
  planRevision: (z.number().int().min(0)).optional(),
  scheduledAt: (z.string().max(32).check(timestampString())).optional(),
});
type CmsPublishEntryJobPayload = z.output<typeof cmsPublishEntryJobPayloadSchema>;

// Keeps one message far below the queue's 128 KB message limit, even with long non-ASCII slugs.
export const CMS_REPURGE_ENTRIES_PER_MESSAGE = 25;
// With the entries, a full message stays near 70 KB, even as 3-byte UTF-8.
export const CMS_REPURGE_PATHNAMES_PER_MESSAGE = 10;
export const CMS_REPURGE_PATHNAME_MAX_LENGTH = 1024;

// The target of one CMS invalidation. Entries go by collection and slug, because a deleted or
// renamed entry has no row left to load. Pathnames are the pages a write moved or removed.
export const cmsRepurgeJobPayloadSchema = z.object({
    entries: (z.array(z.object({
          collection: nonEmptyString.max(SLUG_MAX_LENGTH),
          slug: nonEmptyString.max(SLUG_MAX_LENGTH),
        })).max(CMS_REPURGE_ENTRIES_PER_MESSAGE)).prefault([]),
    // Absent on a message queued before this field existed.
    entryChange: z.enum(CMS_ENTRY_CHANGE_VALUES).prefault(CMS_ENTRY_CHANGES.CONTENT),
    knownPagePathnames: (z.array(nonEmptyString.max(CMS_REPURGE_PATHNAME_MAX_LENGTH)).max(CMS_REPURGE_PATHNAMES_PER_MESSAGE)).prefault([]),
    navigationKeys: (z.array(z.enum(cmsNavigationKeys)).max(cmsNavigationKeys.length)).prefault([]),
    scopes: (z.array(z.enum(CMS_INVALIDATION_SCOPE_VALUES)).max(CMS_INVALIDATION_SCOPE_VALUES.length)).prefault([]),
  }).refine(({ entries, knownPagePathnames, navigationKeys, scopes }) =>
      entries.length + knownPagePathnames.length + navigationKeys.length + scopes.length > 0, "A CMS repurge names at least one entry, page, navigation, or scope");
// Input form: a later message of a split write carries no navigations or scopes.
type CmsRepurgeJobPayload = z.input<typeof cmsRepurgeJobPayloadSchema>;
export type CmsRepurgeTarget = z.output<typeof cmsRepurgeJobPayloadSchema>;

export const teamSessionsRefreshJobPayloadSchema = z.object({
  teamId: nonEmptyString,
});
type TeamSessionsRefreshJobPayload = z.output<typeof teamSessionsRefreshJobPayloadSchema>;

// Retry for a Stripe cancel that failed inline, so a ban is never blocked by a network call.
// Ids only, per the queue payload rule: the handler loads whatever else it needs.
export const billingCancelSubscriptionJobPayloadSchema = z.object({
  teamId: nonEmptyString,
  subscriptionId: nonEmptyString,
});
type BillingCancelSubscriptionJobPayload =
  z.output<typeof billingCancelSubscriptionJobPayloadSchema>;

export const emailWorkJobPayloadSchema = z.object({ messageId: idField() });
type EmailWorkJobPayload = z.output<typeof emailWorkJobPayloadSchema>;

export const analyticsDeliverJobPayloadSchema = z.object({ recordId: idField() });
type AnalyticsDeliverJobPayload = z.output<typeof analyticsDeliverJobPayloadSchema>;

interface ScheduledJobPayloadByType {
  [SCHEDULED_JOB_TYPES.BILLING_CANCEL_SUBSCRIPTION]: BillingCancelSubscriptionJobPayload;
  [SCHEDULED_JOB_TYPES.CMS_PUBLISH_ENTRY]: CmsPublishEntryJobPayload;
  [SCHEDULED_JOB_TYPES.CMS_REPURGE]: CmsRepurgeJobPayload;
  [SCHEDULED_JOB_TYPES.EMAIL_SEND]: EmailSendJobPayload;
  [SCHEDULED_JOB_TYPES.EMAIL_PARSE]: EmailWorkJobPayload;
  [SCHEDULED_JOB_TYPES.EMAIL_DISPATCH]: EmailWorkJobPayload;
  [SCHEDULED_JOB_TYPES.ANALYTICS_DELIVER]: AnalyticsDeliverJobPayload;
  [SCHEDULED_JOB_TYPES.TEAM_SESSIONS_REFRESH]: TeamSessionsRefreshJobPayload;
}

export type ScheduledJobPayload<T extends ScheduledJobType = ScheduledJobType> =
  ScheduledJobPayloadByType[T];

export interface ScheduledQueueMessageFor<T extends ScheduledJobType> {
  type: T;
  payload: ScheduledJobPayload<T>;
  runAt: string;
}

export type ScheduledQueueMessage = {
  [Type in ScheduledJobType]: ScheduledQueueMessageFor<Type>;
}[ScheduledJobType];

export function createScheduledQueueMessage<T extends ScheduledJobType>({
  payload,
  runAt,
  type,
}: {
  payload: ScheduledJobPayload<T>;
  runAt: Date;
  type: T;
}): ScheduledQueueMessageFor<T> {
  return {
    type,
    payload,
    runAt: runAt.toISOString(),
  };
}
