/** @aiPurpose Compose the canonical SaaS tables and relation graph for an explicitly selected application's database. */
import { defineRelations, type InferSelectModel } from "drizzle-orm";
import { userBanEventTable } from "@xsaas/saas-server/modules/account/storage/ban-schema.ts";
import { bannedEmailTable } from "@xsaas/saas-server/modules/identity/storage/registration-schema.ts";
import { teamTable, teamMembershipTable, teamRoleTable, teamInvitationTable, teamTrialReservationTable } from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";
import { apiKeyTable } from "@xsaas/saas-server/modules/api-keys/storage/api-key-schema.ts";
import { oauthAppTable } from "@xsaas/saas-server/modules/oauth/storage/oauth-schema.ts";
import { cmsMediaTable, cmsEntryTable, cmsNavigationItemTable, cmsNavigationRedirectTable, cmsEntryVersionTable, cmsEntryMediaTable, cmsTagTable, cmsEntryTagTable } from "@xsaas/saas-server/modules/cms/storage/cms-schema.ts";
import { scheduledJobTable } from "@xsaas/saas-server/modules/scheduler/storage/scheduler-schema.ts";
import { userTable, passKeyCredentialTable, accountTable, authSessionTable, authVerificationTable } from "@xsaas/saas-server/modules/identity/storage/user-schema.ts";
import { featureOverrideTable, featureOverrideChangeTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";
import * as billingSchema from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
import * as billingReviewSchema from "@xsaas/saas-server/modules/billing/storage/billing-review-schema.ts";
import * as emailSchema from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
import * as feedbackSchema from "@xsaas/saas-server/modules/feedback/storage/feedback-schema.ts";
import * as notificationSchema from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
import * as analyticsSchema from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
import * as promotionSchema from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
import { apiKeyEventTable } from "@xsaas/saas-server/modules/api-keys/storage/api-key-events-schema.ts";

export { userTable, passKeyCredentialTable, accountTable, authSessionTable, authVerificationTable };
export * from "@xsaas/saas-server/modules/billing/storage/billing-schema.ts";
export * from "@xsaas/saas-server/modules/billing/storage/billing-review-schema.ts";
export * from "@xsaas/saas-server/modules/email/storage/email-schema.ts";
export * from "@xsaas/saas-server/modules/feedback/storage/feedback-schema.ts";
export * from "@xsaas/saas-server/modules/notifications/storage/notification-schema.ts";
export * from "@xsaas/saas-server/modules/analytics/storage/analytics-schema.ts";
export * from "@xsaas/saas-server/modules/promotion/storage/promotion-schema.ts";
export { apiKeyEventTable } from "@xsaas/saas-server/modules/api-keys/storage/api-key-events-schema.ts";
export { featureOverrideTable, featureOverrideChangeTable } from "@xsaas/saas-server/modules/configuration/storage/feature-flags-schema.ts";

export * from "@xsaas/saas-server/modules/account/storage/ban-schema.ts";
export * from "@xsaas/saas-server/modules/identity/storage/registration-schema.ts";
export * from "@xsaas/saas-server/modules/teams/storage/team-schema.ts";
export * from "@xsaas/saas-server/modules/api-keys/storage/api-key-schema.ts";
export * from "@xsaas/saas-server/modules/oauth/storage/oauth-schema.ts";
export * from "@xsaas/saas-server/modules/cms/storage/cms-schema.ts";
export * from "@xsaas/saas-server/modules/scheduler/storage/scheduler-schema.ts";

const relationSchema = {
  accountTable,
  authSessionTable,
  authVerificationTable,
  ...billingSchema,
  ...billingReviewSchema,
  ...emailSchema,
  ...feedbackSchema,
  ...notificationSchema,
  ...analyticsSchema,
  ...promotionSchema,
  apiKeyEventTable,
  featureOverrideTable,
  featureOverrideChangeTable,
  apiKeyTable,
  bannedEmailTable,
  cmsNavigationItemTable,
  cmsNavigationRedirectTable,
  cmsEntryMediaTable,
  cmsEntryTable,
  cmsEntryTagTable,
  cmsEntryVersionTable,
  cmsMediaTable,
  cmsTagTable,
  oauthAppTable,
  passKeyCredentialTable,
  scheduledJobTable,
  teamInvitationTable,
  teamMembershipTable,
  teamRoleTable,
  teamTable,
  teamTrialReservationTable,
  userBanEventTable,
  userTable,
};

export const relations = defineRelations(relationSchema, (r) => ({
  promotionCampaignTable: {
    revisions: r.many.promotionCampaignRevisionTable({ from: r.promotionCampaignTable.campaignId, to: r.promotionCampaignRevisionTable.campaignId }),
    claims: r.many.promotionClaimTable({ from: r.promotionCampaignTable.campaignId, to: r.promotionClaimTable.campaignId }),
    enrollments: r.many.promotionEnrollmentTable({ from: r.promotionCampaignTable.campaignId, to: r.promotionEnrollmentTable.campaignId }),
    codeBatches: r.many.promotionCodeBatchTable({ from: r.promotionCampaignTable.campaignId, to: r.promotionCodeBatchTable.campaignId }),
    codes: r.many.promotionCodeTable({ from: r.promotionCampaignTable.campaignId, to: r.promotionCodeTable.campaignId }),
  },
  promotionCampaignRevisionTable: {
    campaign: r.one.promotionCampaignTable({ from: r.promotionCampaignRevisionTable.campaignId, to: r.promotionCampaignTable.campaignId, optional: false }),
  },
  promotionClaimTable: {
    campaign: r.one.promotionCampaignTable({ from: r.promotionClaimTable.campaignId, to: r.promotionCampaignTable.campaignId, optional: false }),
    rewards: r.many.promotionRewardTable({ from: r.promotionClaimTable.claimId, to: r.promotionRewardTable.claimId }),
  },
  promotionRewardTable: {
    claim: r.one.promotionClaimTable({ from: r.promotionRewardTable.claimId, to: r.promotionClaimTable.claimId, optional: false }),
  },
  promotionReferralCodeTable: {},
  promotionRegistrationTable: {},
  promotionEnrollmentTable: {
    campaign: r.one.promotionCampaignTable({ from: r.promotionEnrollmentTable.campaignId, to: r.promotionCampaignTable.campaignId, optional: false }),
  },
  promotionCodeBatchTable: {
    campaign: r.one.promotionCampaignTable({ from: r.promotionCodeBatchTable.campaignId, to: r.promotionCampaignTable.campaignId, optional: false }),
    codes: r.many.promotionCodeTable({ from: r.promotionCodeBatchTable.batchId, to: r.promotionCodeTable.batchId }),
  },
  promotionCodeTable: {
    batch: r.one.promotionCodeBatchTable({ from: r.promotionCodeTable.batchId, to: r.promotionCodeBatchTable.batchId, optional: false }),
    campaign: r.one.promotionCampaignTable({ from: r.promotionCodeTable.campaignId, to: r.promotionCampaignTable.campaignId, optional: false }),
  },
  promotionDiscountResourceTable: {},
  promotionCheckoutAdmissionTable: {},
  commercePaymentSnapshotTable: {},
  commercePaymentHistoryTable: {},
  promotionReferralPaymentTable: {},
  promotionReferralPaymentScopeTable: {},
  promotionReferralPaymentRecoveryTable: {},
  analyticsContextTable: {},
  analyticsOutboxTable: {},
  analyticsSourceContextTable: {},
  feedbackSubmissionTable: {
    user: r.one.userTable({ from: r.feedbackSubmissionTable.userId, to: r.userTable.id }),
    contacts: r.many.feedbackContactTable({ from: r.feedbackSubmissionTable.id, to: r.feedbackContactTable.feedbackId }),
  },
  feedbackContactTable: {
    feedback: r.one.feedbackSubmissionTable({ from: r.feedbackContactTable.feedbackId, to: r.feedbackSubmissionTable.id, optional: false }),
    recipientUser: r.one.userTable({ from: r.feedbackContactTable.recipientUserId, to: r.userTable.id }),
  },
  notificationTable: {
    actor: r.one.userTable({ from: r.notificationTable.actorUserId, to: r.userTable.id }),
    receipts: r.many.notificationReceiptTable({ from: r.notificationTable.id, to: r.notificationReceiptTable.notificationId }),
  },
  notificationReceiptTable: {
    notification: r.one.notificationTable({ from: r.notificationReceiptTable.notificationId, to: r.notificationTable.id, optional: false }),
    user: r.one.userTable({ from: r.notificationReceiptTable.userId, to: r.userTable.id, optional: false }),
  },
  emailConversationTable: {
    messages: r.many.emailMessageTable({ from: r.emailConversationTable.id, to: r.emailMessageTable.conversationId }),
  },
  emailMessageTable: {
    conversation: r.one.emailConversationTable({ from: r.emailMessageTable.conversationId, to: r.emailConversationTable.id }),
    matchedUser: r.one.userTable({ from: r.emailMessageTable.matchedUserId, to: r.userTable.id }),
    requests: r.many.emailRequestTable({ from: r.emailMessageTable.id, to: r.emailRequestTable.messageId }),
    attachments: r.many.emailAttachmentTable({ from: r.emailMessageTable.id, to: r.emailAttachmentTable.messageId }),
    attempts: r.many.emailAttemptTable({ from: r.emailMessageTable.id, to: r.emailAttemptTable.messageId }),
  },
  emailRequestTable: {
    message: r.one.emailMessageTable({ from: r.emailRequestTable.messageId, to: r.emailMessageTable.id }),
  },
  emailAttachmentTable: {
    message: r.one.emailMessageTable({ from: r.emailAttachmentTable.messageId, to: r.emailMessageTable.id, optional: false }),
  },
  emailAttemptTable: {
    message: r.one.emailMessageTable({ from: r.emailAttemptTable.messageId, to: r.emailMessageTable.id, optional: false }),
    deliveryEvents: r.many.emailDeliveryEventTable({ from: r.emailAttemptTable.id, to: r.emailDeliveryEventTable.attemptId }),
  },
  emailDeliveryEventTable: {
    attempt: r.one.emailAttemptTable({ from: r.emailDeliveryEventTable.attemptId, to: r.emailAttemptTable.id }),
  },
  featureOverrideTable: {},
  featureOverrideChangeTable: {},
  billingReceiptTable: {},
  billingCommerceRequestTable: {},
  billingReviewTable: {},
  billingSourceTable: {
    grants: r.many.billingGrantTable({ from: r.billingSourceTable.sourceRecordId, to: r.billingGrantTable.sourceRecordId }),
  },
  billingGrantTable: {
    source: r.one.billingSourceTable({ from: r.billingGrantTable.sourceRecordId, to: r.billingSourceTable.sourceRecordId, optional: false }),
    bucket: r.one.billingBucketTable({ from: r.billingGrantTable.grantId, to: r.billingBucketTable.grantId }),
  },
  billingBalanceTable: {
    buckets: r.many.billingBucketTable({ from: r.billingBalanceTable.balanceId, to: r.billingBucketTable.balanceId }),
  },
  billingBucketTable: {
    balance: r.one.billingBalanceTable({ from: r.billingBucketTable.balanceId, to: r.billingBalanceTable.balanceId, optional: false }),
    grant: r.one.billingGrantTable({ from: r.billingBucketTable.grantId, to: r.billingGrantTable.grantId, optional: false }),
    allocations: r.many.billingAllocationTable({ from: r.billingBucketTable.bucketId, to: r.billingAllocationTable.bucketId }),
    entries: r.many.billingLedgerTable({ from: r.billingBucketTable.bucketId, to: r.billingLedgerTable.bucketId }),
  },
  billingOperationTable: {
    allocations: r.many.billingAllocationTable({ from: r.billingOperationTable.operationId, to: r.billingAllocationTable.operationId }),
  },
  billingAllocationTable: {
    operation: r.one.billingOperationTable({ from: r.billingAllocationTable.operationId, to: r.billingOperationTable.operationId, optional: false }),
    bucket: r.one.billingBucketTable({ from: r.billingAllocationTable.bucketId, to: r.billingBucketTable.bucketId, optional: false }),
  },
  billingEventTable: {
    entries: r.many.billingLedgerTable({ from: r.billingEventTable.eventId, to: r.billingLedgerTable.eventId }),
  },
  billingLedgerTable: {
    event: r.one.billingEventTable({ from: r.billingLedgerTable.eventId, to: r.billingEventTable.eventId, optional: false }),
    bucket: r.one.billingBucketTable({ from: r.billingLedgerTable.bucketId, to: r.billingBucketTable.bucketId, optional: false }),
  },
  billingPurchaseTable: {
    paymentFacts: r.many.billingPaymentFactTable({ from: r.billingPurchaseTable.id, to: r.billingPaymentFactTable.purchaseId }),
  },
  billingPaymentFactTable: {
    purchase: r.one.billingPurchaseTable({ from: r.billingPaymentFactTable.purchaseId, to: r.billingPurchaseTable.id, optional: false }),
  },
  billingFulfillmentTable: {
    attempts: r.many.billingFulfillmentAttemptTable({ from: r.billingFulfillmentTable.id, to: r.billingFulfillmentAttemptTable.fulfillmentId }),
  },
  billingFulfillmentAttemptTable: {
    fulfillment: r.one.billingFulfillmentTable({ from: r.billingFulfillmentAttemptTable.fulfillmentId, to: r.billingFulfillmentTable.id, optional: false }),
  },
  apiKeyTable: {
    user: r.one.userTable({
      from: r.apiKeyTable.userId,
      to: r.userTable.id,
      optional: false,
    }),
    team: r.one.teamTable({
      from: r.apiKeyTable.teamId,
      to: r.teamTable.id,
    }),
  },
  oauthAppTable: {
    ownerUser: r.one.userTable({
      from: r.oauthAppTable.ownerUserId,
      to: r.userTable.id,
    }),
    ownerTeam: r.one.teamTable({
      from: r.oauthAppTable.ownerTeamId,
      to: r.teamTable.id,
    }),
  },
  cmsMediaTable: {
    entryMedia: r.many.cmsEntryMediaTable({
      from: r.cmsMediaTable.id,
      to: r.cmsEntryMediaTable.mediaId,
    }),
    featuredInEntries: r.many.cmsEntryTable({
      from: r.cmsMediaTable.id,
      to: r.cmsEntryTable.featuredImageId,
    }),
    featuredInEntryVersions: r.many.cmsEntryVersionTable({
      from: r.cmsMediaTable.id,
      to: r.cmsEntryVersionTable.featuredImageId,
    }),
    uploadedByUser: r.one.userTable({
      from: r.cmsMediaTable.uploadedBy,
      to: r.userTable.id,
      optional: false,
    }),
  },
  cmsEntryMediaTable: {
    entry: r.one.cmsEntryTable({
      from: r.cmsEntryMediaTable.entryId,
      to: r.cmsEntryTable.id,
      optional: false,
    }),
    media: r.one.cmsMediaTable({
      from: r.cmsEntryMediaTable.mediaId,
      to: r.cmsMediaTable.id,
      optional: false,
    }),
  },
  cmsTagTable: {
    entries: r.many.cmsEntryTagTable({
      from: r.cmsTagTable.id,
      to: r.cmsEntryTagTable.tagId,
    }),
    createdByUser: r.one.userTable({
      from: r.cmsTagTable.createdBy,
      to: r.userTable.id,
      optional: false,
    }),
  },
  cmsEntryTagTable: {
    entry: r.one.cmsEntryTable({
      from: r.cmsEntryTagTable.entryId,
      to: r.cmsEntryTable.id,
      optional: false,
    }),
    tag: r.one.cmsTagTable({
      from: r.cmsEntryTagTable.tagId,
      to: r.cmsTagTable.id,
      optional: false,
    }),
  },
  cmsEntryTable: {
    createdByUser: r.one.userTable({
      from: r.cmsEntryTable.createdBy,
      to: r.userTable.id,
      optional: false,
    }),
    featuredImage: r.one.cmsMediaTable({
      from: r.cmsEntryTable.featuredImageId,
      to: r.cmsMediaTable.id,
    }),
    entryMedia: r.many.cmsEntryMediaTable({
      from: r.cmsEntryTable.id,
      to: r.cmsEntryMediaTable.entryId,
    }),
    tags: r.many.cmsEntryTagTable({
      from: r.cmsEntryTable.id,
      to: r.cmsEntryTagTable.entryId,
    }),
    versions: r.many.cmsEntryVersionTable({
      from: r.cmsEntryTable.id,
      to: r.cmsEntryVersionTable.entryId,
    }),
    navigationItems: r.many.cmsNavigationItemTable({
      from: r.cmsEntryTable.id,
      to: r.cmsNavigationItemTable.entryId,
    }),
  },
  cmsEntryVersionTable: {
    entry: r.one.cmsEntryTable({
      from: r.cmsEntryVersionTable.entryId,
      to: r.cmsEntryTable.id,
      optional: false,
    }),
    createdByUser: r.one.userTable({
      from: r.cmsEntryVersionTable.createdBy,
      to: r.userTable.id,
      optional: false,
    }),
    featuredImage: r.one.cmsMediaTable({
      from: r.cmsEntryVersionTable.featuredImageId,
      to: r.cmsMediaTable.id,
    }),
  },
  cmsNavigationItemTable: {
    entry: r.one.cmsEntryTable({
      from: r.cmsNavigationItemTable.entryId,
      to: r.cmsEntryTable.id,
    }),
    // parentId carries no database-level FK (a self-referencing constraint would make any
    // future rebuild of this table order-dependent); the tree is enforced in app code.
    parent: r.one.cmsNavigationItemTable({
      from: r.cmsNavigationItemTable.parentId,
      to: r.cmsNavigationItemTable.id,
    }),
    children: r.many.cmsNavigationItemTable({
      from: r.cmsNavigationItemTable.id,
      to: r.cmsNavigationItemTable.parentId,
    }),
  },
  teamTable: {
    memberships: r.many.teamMembershipTable({
      from: r.teamTable.id,
      to: r.teamMembershipTable.teamId,
    }),
    invitations: r.many.teamInvitationTable({
      from: r.teamTable.id,
      to: r.teamInvitationTable.teamId,
    }),
    roles: r.many.teamRoleTable({
      from: r.teamTable.id,
      to: r.teamRoleTable.teamId,
    }),
    apiKeys: r.many.apiKeyTable({
      from: r.teamTable.id,
      to: r.apiKeyTable.teamId,
    }),
    ownedOAuthApps: r.many.oauthAppTable({
      from: r.teamTable.id,
      to: r.oauthAppTable.ownerTeamId,
    }),
    // One row at most: team_trial_reservation_team_id_unique makes this a 1:0..1 edge.
    trialReservation: r.one.teamTrialReservationTable({
      from: r.teamTable.id,
      to: r.teamTrialReservationTable.teamId,
    }),
  },
  teamRoleTable: {
    team: r.one.teamTable({
      from: r.teamRoleTable.teamId,
      to: r.teamTable.id,
      optional: false,
    }),
  },
  teamMembershipTable: {
    team: r.one.teamTable({
      from: r.teamMembershipTable.teamId,
      to: r.teamTable.id,
      optional: false,
    }),
    user: r.one.userTable({
      from: r.teamMembershipTable.userId,
      to: r.userTable.id,
      optional: false,
    }),
    invitedByUser: r.one.userTable({
      from: r.teamMembershipTable.invitedBy,
      to: r.userTable.id,
    }),
  },
  teamInvitationTable: {
    team: r.one.teamTable({
      from: r.teamInvitationTable.teamId,
      to: r.teamTable.id,
      optional: false,
    }),
    invitedByUser: r.one.userTable({
      from: r.teamInvitationTable.invitedBy,
      to: r.userTable.id,
      optional: false,
    }),
    acceptedByUser: r.one.userTable({
      from: r.teamInvitationTable.acceptedBy,
      to: r.userTable.id,
    }),
  },
  teamTrialReservationTable: {
    team: r.one.teamTable({
      from: r.teamTrialReservationTable.teamId,
      to: r.teamTable.id,
      optional: false,
    }),
    user: r.one.userTable({
      from: r.teamTrialReservationTable.userId,
      to: r.userTable.id,
      optional: false,
    }),
  },
  userTable: {
    accounts: r.many.accountTable({ from: r.userTable.id, to: r.accountTable.userId }),
    sessions: r.many.authSessionTable({ from: r.userTable.id, to: r.authSessionTable.userId }),
    matchedEmailMessages: r.many.emailMessageTable({ from: r.userTable.id, to: r.emailMessageTable.matchedUserId }),
    feedbackSubmissions: r.many.feedbackSubmissionTable({ from: r.userTable.id, to: r.feedbackSubmissionTable.userId }),
    feedbackContacts: r.many.feedbackContactTable({ from: r.userTable.id, to: r.feedbackContactTable.recipientUserId }),
    publishedNotifications: r.many.notificationTable({ from: r.userTable.id, to: r.notificationTable.actorUserId }),
    notificationReceipts: r.many.notificationReceiptTable({ from: r.userTable.id, to: r.notificationReceiptTable.userId }),
    apiKeys: r.many.apiKeyTable({
      from: r.userTable.id,
      to: r.apiKeyTable.userId,
    }),
    passkeys: r.many.passKeyCredentialTable({
      from: r.userTable.id,
      to: r.passKeyCredentialTable.userId,
    }),
    ownedOAuthApps: r.many.oauthAppTable({
      from: r.userTable.id,
      to: r.oauthAppTable.ownerUserId,
    }),
    teamMemberships: r.many.teamMembershipTable({
      from: r.userTable.id,
      to: r.teamMembershipTable.userId,
    }),
    invitedTeamMemberships: r.many.teamMembershipTable({
      from: r.userTable.id,
      to: r.teamMembershipTable.invitedBy,
    }),
    sentTeamInvitations: r.many.teamInvitationTable({
      from: r.userTable.id,
      to: r.teamInvitationTable.invitedBy,
    }),
    acceptedTeamInvitations: r.many.teamInvitationTable({
      from: r.userTable.id,
      to: r.teamInvitationTable.acceptedBy,
    }),
    // One row at most: team_trial_reservation_user_id_unique makes this a 1:0..1 edge.
    trialReservation: r.one.teamTrialReservationTable({
      from: r.userTable.id,
      to: r.teamTrialReservationTable.userId,
    }),
    cmsEntries: r.many.cmsEntryTable({
      from: r.userTable.id,
      to: r.cmsEntryTable.createdBy,
    }),
    cmsEntryVersions: r.many.cmsEntryVersionTable({
      from: r.userTable.id,
      to: r.cmsEntryVersionTable.createdBy,
    }),
    cmsMedia: r.many.cmsMediaTable({
      from: r.userTable.id,
      to: r.cmsMediaTable.uploadedBy,
    }),
    cmsTags: r.many.cmsTagTable({
      from: r.userTable.id,
      to: r.cmsTagTable.createdBy,
    }),
    banEvents: r.many.userBanEventTable({
      from: r.userTable.id,
      to: r.userBanEventTable.userId,
    }),
  },
  userBanEventTable: {
    user: r.one.userTable({
      from: r.userBanEventTable.userId,
      to: r.userTable.id,
      optional: false,
    }),
  },
  accountTable: {
    user: r.one.userTable({ from: r.accountTable.userId, to: r.userTable.id, optional: false }),
  },
  authSessionTable: {
    user: r.one.userTable({ from: r.authSessionTable.userId, to: r.userTable.id, optional: false }),
  },
  passKeyCredentialTable: {
    user: r.one.userTable({
      from: r.passKeyCredentialTable.userId,
      to: r.userTable.id,
      optional: false,
    }),
  },
}));

// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type User = InferSelectModel<typeof userTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type PassKeyCredential = InferSelectModel<typeof passKeyCredentialTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type Team = InferSelectModel<typeof teamTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type TeamMembership = InferSelectModel<typeof teamMembershipTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type TeamRole = InferSelectModel<typeof teamRoleTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type TeamInvitation = InferSelectModel<typeof teamInvitationTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type TeamTrialReservation = InferSelectModel<typeof teamTrialReservationTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type ApiKey = InferSelectModel<typeof apiKeyTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type OAuthApp = InferSelectModel<typeof oauthAppTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsEntry = InferSelectModel<typeof cmsEntryTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsMedia = InferSelectModel<typeof cmsMediaTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsEntryMedia = InferSelectModel<typeof cmsEntryMediaTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsTag = InferSelectModel<typeof cmsTagTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsEntryTag = InferSelectModel<typeof cmsEntryTagTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsEntryVersion = InferSelectModel<typeof cmsEntryVersionTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsNavigationItem = InferSelectModel<typeof cmsNavigationItemTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type CmsNavigationRedirect = InferSelectModel<typeof cmsNavigationRedirectTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type ScheduledJob = InferSelectModel<typeof scheduledJobTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type UserBanEvent = InferSelectModel<typeof userBanEventTable>;
// oxlint-disable-next-line project/no-unused-module-exports -- Drizzle schema model types are exported as app/tooling contracts.
export type BannedEmail = InferSelectModel<typeof bannedEmailTable>;
