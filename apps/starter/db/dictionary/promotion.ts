/** @aiPurpose Exact Promotion and trusted payment metadata without runtime service dependencies. */
import type { TableMetadata } from "./types";

const createdAt = { message: "createdAt", format: "unixMilliseconds" } as const;
const updatedAt = { message: "updatedAt", format: "unixMilliseconds" } as const;
const campaign = { campaignId: "promotionCampaignId", ruleKey: "promotionRuleKey", campaignRevision: "promotionCampaignRevision" } as const;
const source = { sourceKind: "promotionSourceKind", sourceId: "promotionSourceId" } as const;
const target = {
  targetUserId: { message: "promotionTargetUser", references: "user.id" },
  workspaceId: { message: "promotionWorkspace", references: "team.id" },
} as const;
const provider = { provider: "provider", accountId: "providerAccount", providerMode: "providerMode" } as const;

/** @aiPurpose Describe every Promotion schema column. @aiUsage Spread into dictionaryMetadata; table and column keys match Drizzle exports. */
export const promotionDictionary = {
  promotionCampaignTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/campaigns/index.ts",
    columns: {
      campaignId: "promotionCampaignId", state: "promotionCampaignState", draft: "promotionDraft",
      draftVersion: "promotionDraftVersion", activeRevision: "promotionActiveRevision", createdAt, updatedAt,
    },
  },
  promotionCampaignRevisionTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/campaigns/index.ts",
    columns: {
      revisionId: "promotionRevisionId", campaignId: "promotionCampaignId", revision: "promotionCampaignRevision",
      terms: "promotionTerms", publishedAt: { message: "promotionPublishedAt", format: "unixMilliseconds" },
    },
  },
  promotionClaimTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/claims/service.ts",
    columns: {
      ...campaign, ...source, ...target, claimId: "promotionClaimId",
      actorUserId: { message: "promotionActorUser", references: "user.id" },
      periodKey: "promotionPeriodKey", admissionKey: "promotionAdmissionKey", requestKey: "promotionClaimRequest",
      parameters: { message: "promotionClaimParameters", format: "json" },
      codeId: { message: "promotionCodeId", references: "promotion_code.codeId" },
      budgetUnits: "promotionBudgetUnits", createdAt,
    },
  },
  promotionRewardTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/claims/service.ts; packages/saas-server/src/modules/promotion/rewards/service.ts",
    columns: {
      ...campaign, ...source, ...target, rewardId: "promotionRewardId", claimId: "promotionClaimId",
      packageId: "packageId", packageRevision: "packageRevision", quantity: "promotionRewardQuantity", budgetUnits: "promotionBudgetUnits",
      startsAt: { message: "promotionStartsAt", format: "unixMilliseconds" },
      expiresAt: { message: "grantExpires", format: "unixMilliseconds" }, occurrence: "promotionOccurrence",
      status: "promotionRewardStatus", fulfillmentIds: "promotionFulfillmentIds", lastError: "promotionRewardError",
      attemptCount: "promotionRewardAttempts", nextAttemptAt: { message: "promotionNextAttemptAt", format: "unixMilliseconds" },
      createdAt, updatedAt, canceledAt: { message: "promotionCanceledAt", format: "unixMilliseconds" },
    },
  },
  promotionReferralCodeTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/referrals/service.ts",
    columns: {
      referralCodeId: "promotionReferralCodeId", userId: "userId",
      workspaceId: { message: "promotionWorkspace", references: "team.id" }, code: "promotionReferralCode", createdAt,
      revokedAt: { message: "promotionReferralRevokedAt", format: "unixMilliseconds" },
    },
  },
  promotionRegistrationTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/accounts/client.ts; packages/saas-server/src/modules/promotion/repository/onboarding/client.ts",
    columns: {
      registrationId: "promotionRegistrationId", userId: "userId", method: "promotionRegistrationMethod",
      registeredAt: { message: "promotionRegisteredAt", format: "unixMilliseconds" },
      verifiedAt: { message: "promotionRegistrationVerifiedAt", format: "unixMilliseconds" },
      personalWorkspaceId: { message: "promotionPersonalWorkspace", references: "team.id" },
      referrerUserId: { message: "promotionReferrerUser", references: "user.id" },
      referrerWorkspaceId: { message: "promotionReferrerWorkspace", references: "team.id" },
      referralCode: "promotionRegistrationCode", offersJson: "promotionRegistrationOffers",
      processedAt: { message: "promotionRegistrationProcessedAt", format: "unixMilliseconds" },
      lastAttemptAt: { message: "promotionLastAttemptAt", format: "unixMilliseconds" },
    },
  },
  promotionEnrollmentTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/onboarding/client.ts",
    columns: {
      ...campaign, ...source, ...target, enrollmentId: "promotionEnrollmentId", userId: "userId",
      startsAt: { message: "promotionEnrollmentStartsAt", format: "unixMilliseconds" },
      paymentsUntil: { message: "promotionPaymentsUntil", format: "unixMilliseconds" },
      claimId: { message: "promotionEnrollmentClaim", references: "promotion_claim.claimId" },
      rejectionCode: "promotionEnrollmentRejection", createdAt,
    },
  },
  promotionCodeBatchTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/codes/service.ts",
    columns: {
      batchId: "promotionBatchId", campaignId: "promotionCampaignId", ruleKey: "promotionRuleKey", label: "promotionBatchLabel",
      issuanceActorUserId: { message: "promotionIssuanceActor", references: "user.id" },
      issuanceRequestKey: "promotionIssuanceRequest",
      count: "promotionBatchCount", maximumClaims: "promotionMaximumClaims",
      disabledAt: { message: "promotionDisabledAt", format: "unixMilliseconds" }, createdAt,
    },
  },
  promotionCodeTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/codes/service.ts",
    columns: {
      codeId: "promotionCodeId", batchId: "promotionBatchId", campaignId: "promotionCampaignId", ruleKey: "promotionRuleKey",
      code: "promotionRedemptionCode", maximumClaims: "promotionMaximumClaims", maximumUserClaims: "promotionMaximumUserClaims",
      startsAt: { message: "promotionCodeStartsAt", format: "unixMilliseconds" },
      endsAt: { message: "promotionCodeEndsAt", format: "unixMilliseconds" },
      disabledAt: { message: "promotionDisabledAt", format: "unixMilliseconds" }, createdAt,
    },
  },
  promotionDiscountResourceTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/discounts/resources/client.ts; packages/saas-server/src/modules/promotion/discounts/resources/contracts.ts",
    columns: {
      operationId: "promotionDiscountOperationId", accountId: "providerAccount", mode: "providerMode",
      requestKey: "promotionDiscountRequest", revisionId: "promotionDiscountRevision", kind: "promotionDiscountKind",
      specification: "promotionDiscountSpecification", providerIdempotencyKey: "promotionProviderIdempotencyKey",
      providerObjectId: "promotionDiscountProviderObject",
      couponResourceId: { message: "promotionCouponResource", references: "promotion_discount_resource.operationId" },
      desiredState: "promotionDiscountDesiredState", status: "promotionDiscountStatus", providerSnapshot: "promotionProviderSnapshot",
      lastError: "promotionDiscountError", leaseToken: "promotionLeaseToken",
      leaseUntil: { message: "promotionLeaseUntil", format: "unixMilliseconds" },
      firstAttemptAt: { message: "promotionFirstAttemptAt", format: "unixMilliseconds" }, createdAt, updatedAt,
      verifiedAt: { message: "promotionDiscountVerifiedAt", format: "unixMilliseconds" }, version: "optimisticVersion",
    },
  },
  promotionCheckoutAdmissionTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/discounts/checkout/client.ts; packages/saas-server/src/modules/promotion/discounts/checkout/contracts.ts",
    columns: {
      admissionId: "promotionCheckoutAdmissionId", scopeKey: { message: "scopeKey", format: "json" },
      requestKey: "requestKey", requestPayload: { message: "purchaseRequest", format: "json" },
      checkoutContext: "promotionCheckoutContext", snapshot: "purchaseDiscountSnapshot", createdAt,
      providerObjectId: "promotionCheckoutProviderObject",
    },
  },
  commercePaymentSnapshotTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; src/lib/billing/commerce/facts/store.ts; packages/saas-server/src/modules/billing/commerce/facts/contracts.ts",
    columns: {
      ...provider, id: "id", paymentId: "commercePaymentIdentity", eventId: "providerEvent",
      buyerId: { message: "commerceBuyerId", references: "user.id" },
      workspaceId: { message: "promotionWorkspace", references: "team.id" },
      eventCreatedAt: { message: "commerceEventCreatedAt", format: "unixMilliseconds" },
      observedAt: { message: "commerceObservedAt", format: "unixMilliseconds" }, createdAt, snapshot: "commercePaymentSnapshot",
    },
  },
  commercePaymentHistoryTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/billing/commerce/facts/history.ts",
    columns: {
      ...provider, id: "id", buyerId: { message: "commerceBuyerId", references: "user.id" },
      scanId: "commerceScanId", customerIds: "commerceCustomerIds", customerIndex: "commerceCustomerIndex", stage: "commerceHistoryStage",
      cursor: "commerceHistoryCursor", startedAt: { message: "commerceHistoryStartedAt", format: "unixMilliseconds" },
      completeThrough: { message: "commerceCompleteThrough", format: "unixMilliseconds" },
      reviewReason: "commerceHistoryReviewReason", updatedAt,
    },
  },
  promotionReferralPaymentTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/referral-payments/client.ts; packages/saas-server/src/modules/promotion/referral-payments/contracts.ts",
    columns: {
      id: "id", identity: "promotionRebateIdentity",
      enrollmentId: { message: "promotionEnrollmentId", references: "promotion_enrollment.enrollmentId" },
      buyerUserId: { message: "commerceBuyerId", references: "user.id" }, canonicalPaymentId: "commercePaymentIdentity",
      receipt: "promotionRebateReceipt", version: "optimisticVersion", createdAt, updatedAt,
      recoverAt: { message: "promotionRecoverAt", format: "unixMilliseconds" },
    },
  },
  promotionReferralPaymentScopeTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/repository/referral-payments/client.ts",
    columns: {
      id: "id", enrollmentId: { message: "promotionEnrollmentId", references: "promotion_enrollment.enrollmentId" },
      providerScope: "promotionRebateProviderScope", createdAt,
    },
  },
  promotionReferralPaymentRecoveryTable: {
    source: "packages/saas-server/src/modules/promotion/storage/promotion-schema.ts; packages/saas-server/src/modules/promotion/referral-payments/recovery.ts",
    columns: {
      id: "id", buyerUserId: { message: "commerceBuyerId", references: "user.id" },
      lastAttemptAt: { message: "promotionLastAttemptAt", format: "unixMilliseconds" },
    },
  },
} satisfies Record<string, TableMetadata>;
