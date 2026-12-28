/** @aiPurpose Promotion immutable campaign, admission and recoverable reward facts in D1. */
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import type { CampaignState, CampaignTerms, PromotionReward, PromotionSource } from "@xsaas/saas-server/modules/promotion/contracts.ts";
import { createRandomId } from "@xsaas/saas-server/runtime/utils/random-token.ts";
import type { DiscountResourceFailureCode, DiscountResourceSnapshot, DiscountResourceSpecification } from "@xsaas/saas-server/modules/promotion/discounts/resources/contracts.ts";
import type { CheckoutDiscountContext, CheckoutDiscountSnapshot } from "@xsaas/saas-server/modules/promotion/discounts/checkout/contracts.ts";
import type { TrustedPaymentSnapshot } from "@xsaas/saas-server/modules/billing/commerce/facts/contracts.ts";
import type { ReferralPaymentReceipt } from "@xsaas/saas-server/modules/promotion/referral-payments/contracts.ts";
import type { ReferralRegistration } from "@xsaas/saas-server/modules/promotion/referrals/model.ts";
import type { ProviderScope } from "@xsaas/saas-server/modules/billing/commerce/contracts.ts";

export const promotionCampaignTable = sqliteTable("promotion_campaign", {
  campaignId: text().primaryKey().$defaultFn(createRandomId),
  state: text().$type<CampaignState>().notNull(),
  draft: text({ mode: "json" }).$type<CampaignTerms>().notNull(),
  draftVersion: integer().notNull(),
  activeRevision: integer(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
}, (table) => [index("promotion_campaign_created").on(table.createdAt, table.campaignId)]);

export const promotionCampaignRevisionTable = sqliteTable("promotion_campaign_revision", {
  revisionId: text().primaryKey().$defaultFn(createRandomId),
  campaignId: text().notNull().references(() => promotionCampaignTable.campaignId),
  revision: integer().notNull(),
  terms: text({ mode: "json" }).$type<CampaignTerms>().notNull(),
  publishedAt: integer().notNull(),
}, (table) => [uniqueIndex("promotion_campaign_revision_identity").on(table.campaignId, table.revision)]);

export const promotionClaimTable = sqliteTable("promotion_claim", {
  claimId: text().primaryKey().$defaultFn(createRandomId),
  campaignId: text().notNull().references(() => promotionCampaignTable.campaignId),
  campaignRevision: integer().notNull(),
  ruleKey: text().notNull(),
  actorUserId: text().notNull(),
  targetUserId: text().notNull(),
  workspaceId: text().notNull(),
  sourceKind: text().$type<PromotionSource["kind"]>().notNull(),
  sourceId: text().notNull(),
  periodKey: text().notNull(),
  admissionKey: text().notNull(),
  requestKey: text().notNull(),
  parameters: text().notNull(),
  codeId: text(),
  budgetUnits: integer().notNull(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("promotion_claim_request").on(table.actorUserId, table.requestKey),
  uniqueIndex("promotion_claim_admission").on(table.admissionKey),
  index("promotion_claim_campaign").on(table.campaignId, table.actorUserId, table.periodKey),
  index("promotion_claim_actor_created").on(table.actorUserId, table.createdAt, table.claimId),
  index("promotion_claim_code").on(table.codeId, table.actorUserId),
]);

export const promotionRewardTable = sqliteTable("promotion_reward", {
  rewardId: text().primaryKey().$defaultFn(createRandomId),
  claimId: text().notNull().references(() => promotionClaimTable.claimId),
  campaignId: text().notNull(),
  campaignRevision: integer().notNull(),
  ruleKey: text().notNull(),
  sourceKind: text().$type<PromotionSource["kind"]>().notNull(),
  sourceId: text().notNull(),
  targetUserId: text().notNull(),
  workspaceId: text().notNull(),
  packageId: text().notNull(),
  packageRevision: integer().notNull(),
  quantity: integer().notNull(),
  budgetUnits: integer().notNull(),
  startsAt: integer().notNull(),
  expiresAt: integer(),
  occurrence: integer().notNull(),
  status: text().$type<PromotionReward["status"]>().notNull(),
  fulfillmentIds: text({ mode: "json" }).$type<string[]>().notNull(),
  lastError: text(),
  attemptCount: integer().notNull(),
  nextAttemptAt: integer().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  canceledAt: integer(),
}, (table) => [
  uniqueIndex("promotion_reward_claim_occurrence").on(table.claimId, table.occurrence),
  index("promotion_reward_pending").on(table.status, table.nextAttemptAt, table.rewardId),
  index("promotion_reward_target_created").on(table.targetUserId, table.createdAt, table.rewardId),
]);

export const promotionReferralCodeTable = sqliteTable("promotion_referral_code", {
  referralCodeId: text().primaryKey().$defaultFn(createRandomId),
  userId: text().notNull(),
  workspaceId: text().notNull(),
  code: text().notNull(),
  createdAt: integer().notNull(),
  revokedAt: integer(),
}, (table) => [
  uniqueIndex("promotion_referral_code_user").on(table.userId),
  uniqueIndex("promotion_referral_code_value").on(table.code),
]);

export const promotionRegistrationTable = sqliteTable("promotion_registration", {
  registrationId: text().primaryKey().$defaultFn(createRandomId),
  userId: text().notNull(),
  method: text().$type<ReferralRegistration["method"]>().notNull(),
  registeredAt: integer().notNull(),
  verifiedAt: integer(),
  personalWorkspaceId: text(),
  referrerUserId: text(),
  referrerWorkspaceId: text(),
  referralCode: text(),
  offersJson: text({ mode: "json" }).$type<{ campaignId: string; campaignRevision: number; ruleKey: string; terms: CampaignTerms }[]>(),
  processedAt: integer(),
  lastAttemptAt: integer(),
}, (table) => [
  uniqueIndex("promotion_registration_user").on(table.userId),
  index("promotion_registration_pending").on(table.processedAt, table.verifiedAt, table.registrationId),
  index("promotion_registration_referrer").on(table.referrerUserId, table.registeredAt, table.registrationId),
]);

export const promotionEnrollmentTable = sqliteTable("promotion_enrollment", {
  enrollmentId: text().primaryKey().$defaultFn(createRandomId),
  userId: text().notNull(),
  campaignId: text().notNull().references(() => promotionCampaignTable.campaignId),
  ruleKey: text().notNull(),
  campaignRevision: integer().notNull(),
  sourceKind: text().$type<PromotionSource["kind"]>().notNull(),
  sourceId: text().notNull(),
  targetUserId: text().notNull(),
  workspaceId: text().notNull(),
  startsAt: integer().notNull(),
  paymentsUntil: integer(),
  claimId: text(),
  rejectionCode: text(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("promotion_enrollment_user_rule").on(table.userId, table.campaignId, table.ruleKey),
  index("promotion_enrollment_pending").on(table.claimId, table.createdAt, table.enrollmentId),
]);

export const promotionCodeBatchTable = sqliteTable("promotion_code_batch", {
  batchId: text().primaryKey().$defaultFn(createRandomId),
  campaignId: text().notNull().references(() => promotionCampaignTable.campaignId),
  ruleKey: text().notNull(),
  label: text().notNull(),
  issuanceActorUserId: text(),
  issuanceRequestKey: text(),
  count: integer().notNull(),
  maximumClaims: integer().notNull(),
  disabledAt: integer(),
  createdAt: integer().notNull(),
}, (table) => [
  index("promotion_code_batch_created").on(table.createdAt, table.batchId),
  uniqueIndex("promotion_code_batch_issuance").on(table.issuanceActorUserId, table.issuanceRequestKey),
]);

export const promotionCodeTable = sqliteTable("promotion_code", {
  codeId: text().primaryKey().$defaultFn(createRandomId),
  batchId: text().notNull().references(() => promotionCodeBatchTable.batchId),
  campaignId: text().notNull().references(() => promotionCampaignTable.campaignId),
  ruleKey: text().notNull(),
  code: text().notNull(),
  maximumClaims: integer().notNull(),
  maximumUserClaims: integer().notNull(),
  startsAt: integer().notNull(),
  endsAt: integer().notNull(),
  disabledAt: integer(),
  createdAt: integer().notNull(),
}, (table) => [
  uniqueIndex("promotion_code_value").on(table.code),
  index("promotion_code_batch_lookup").on(table.batchId, table.codeId),
]);

export const promotionDiscountResourceTable = sqliteTable("promotion_discount_resource", {
  operationId: text().primaryKey().$defaultFn(createRandomId),
  accountId: text().notNull(),
  mode: text().$type<"test" | "live">().notNull(),
  requestKey: text().notNull(),
  revisionId: text().notNull(),
  kind: text().$type<"coupon" | "promotion_code">().notNull(),
  specification: text({ mode: "json" }).$type<DiscountResourceSpecification>().notNull(),
  providerIdempotencyKey: text().notNull(),
  providerObjectId: text(),
  couponResourceId: text(),
  desiredState: text().$type<"enabled" | "disabled">().notNull(),
  status: text().$type<"prepared" | "writing" | "unknown" | "ready" | "disabled" | "needs_attention">().notNull(),
  providerSnapshot: text({ mode: "json" }).$type<DiscountResourceSnapshot>(),
  lastError: text().$type<DiscountResourceFailureCode>(),
  leaseToken: text(),
  leaseUntil: integer(),
  firstAttemptAt: integer(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  verifiedAt: integer(),
  version: integer().notNull(),
}, (table) => [
  uniqueIndex("promotion_discount_resource_request").on(table.accountId, table.mode, table.requestKey),
  uniqueIndex("promotion_discount_resource_provider").on(table.accountId, table.mode, table.kind, table.providerObjectId),
  index("promotion_discount_resource_status").on(table.status, table.updatedAt, table.operationId),
]);

export const promotionCheckoutAdmissionTable = sqliteTable("promotion_checkout_admission", {
  admissionId: text().primaryKey().$defaultFn(createRandomId),
  scopeKey: text().notNull(),
  requestKey: text().notNull(),
  requestPayload: text().notNull(),
  checkoutContext: text({ mode: "json" }).$type<CheckoutDiscountContext>(),
  snapshot: text({ mode: "json" }).$type<CheckoutDiscountSnapshot>(),
  createdAt: integer().notNull(),
  providerObjectId: text(),
}, (table) => [uniqueIndex("promotion_checkout_admission_request").on(table.scopeKey, table.requestKey)]);

export const commercePaymentSnapshotTable = sqliteTable("commerce_payment_snapshot", {
  id: text().primaryKey().$defaultFn(createRandomId),
  provider: text().notNull(),
  accountId: text().notNull(),
  providerMode: text().$type<"test" | "live">().notNull(),
  paymentId: text().notNull(),
  eventId: text().notNull(),
  buyerId: text(),
  workspaceId: text().notNull(),
  eventCreatedAt: integer().notNull(),
  observedAt: integer().notNull(),
  createdAt: integer().notNull(),
  snapshot: text({ mode: "json" }).$type<TrustedPaymentSnapshot>().notNull(),
}, (table) => [
  uniqueIndex("commerce_payment_snapshot_event").on(table.provider, table.accountId, table.providerMode, table.paymentId, table.eventId),
  index("commerce_payment_snapshot_payment").on(table.paymentId, table.observedAt),
  index("commerce_payment_snapshot_buyer").on(table.buyerId, table.eventCreatedAt),
]);

export const commercePaymentHistoryTable = sqliteTable("commerce_payment_history", {
  id: text().primaryKey().$defaultFn(createRandomId),
  provider: text().notNull(),
  accountId: text().notNull(),
  providerMode: text().$type<"test" | "live">().notNull(),
  buyerId: text().notNull(),
  customerIds: text({ mode: "json" }).$type<string[]>().notNull(),
  customerIndex: integer().notNull(),
  scanId: text().notNull(),
  stage: text().$type<"invoices" | "sessions" | "complete" | "review">().notNull(),
  cursor: text(),
  startedAt: integer().notNull(),
  completeThrough: integer(),
  reviewReason: text(),
  updatedAt: integer().notNull(),
}, (table) => [uniqueIndex("commerce_payment_history_buyer").on(table.provider, table.accountId, table.providerMode, table.buyerId)]);

export const promotionReferralPaymentTable = sqliteTable("promotion_referral_payment", {
  id: text().primaryKey().$defaultFn(createRandomId),
  identity: text().notNull(),
  enrollmentId: text().notNull(),
  buyerUserId: text().notNull(),
  canonicalPaymentId: text().notNull(),
  receipt: text({ mode: "json" }).$type<ReferralPaymentReceipt>().notNull(),
  version: integer().notNull(),
  createdAt: integer().notNull(),
  updatedAt: integer().notNull(),
  recoverAt: integer(),
}, (table) => [
  uniqueIndex("promotion_referral_payment_identity").on(table.identity),
  index("promotion_referral_payment_enrollment").on(table.enrollmentId, table.createdAt),
  index("promotion_referral_payment_recover_at").on(table.recoverAt, table.id),
]);

export const promotionReferralPaymentScopeTable = sqliteTable("promotion_referral_payment_scope", {
  id: text().primaryKey().$defaultFn(createRandomId),
  enrollmentId: text().notNull(),
  providerScope: text({ mode: "json" }).$type<ProviderScope>().notNull(),
  createdAt: integer().notNull(),
}, (table) => [uniqueIndex("promotion_referral_payment_scope_enrollment").on(table.enrollmentId)]);

export const promotionReferralPaymentRecoveryTable = sqliteTable("promotion_referral_payment_recovery", {
  id: text().primaryKey().$defaultFn(createRandomId),
  buyerUserId: text().notNull(),
  lastAttemptAt: integer().notNull(),
}, (table) => [uniqueIndex("promotion_referral_payment_recovery_buyer").on(table.buyerUserId)]);
