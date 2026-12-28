CREATE TABLE `auth_account` (
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`accountId` text NOT NULL,
	`providerId` text NOT NULL,
	`password` text,
	`accessToken` text,
	`refreshToken` text,
	`idToken` text,
	`accessTokenExpiresAt` integer,
	`refreshTokenExpiresAt` integer,
	`scope` text,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	CONSTRAINT `fk_auth_account_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `api_key_event` (
	`id` text(255) PRIMARY KEY,
	`occurredAt` text NOT NULL,
	`keyId` text(255),
	`userId` text(255),
	`teamId` text(255),
	`keyName` text(100),
	`keyPrefix` text(32),
	`last4` text(8),
	`keyCreatedAt` text,
	`keyExpiresAt` text,
	`actorKind` text(16) NOT NULL,
	`actorId` text(255),
	`event` text(32) NOT NULL,
	`beforeScopes` text,
	`afterScopes` text,
	`reason` text(1000)
);
--> statement-breakpoint
CREATE TABLE `api_key` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`teamId` text,
	`name` text(255) NOT NULL,
	`keyHash` text(64) NOT NULL,
	`keyPrefix` text(32) NOT NULL,
	`last4` text(8) NOT NULL,
	`scopes` text NOT NULL,
	`expiresAt` integer,
	`revokedAt` integer,
	`lastUsedAt` integer,
	CONSTRAINT `fk_api_key_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_api_key_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`)
);
--> statement-breakpoint
CREATE TABLE `auth_session` (
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`token` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`ipAddress` text,
	`userAgent` text,
	`selectedTeam` text,
	CONSTRAINT `fk_auth_session_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `auth_verification` (
	`id` text PRIMARY KEY,
	`identifier` text NOT NULL,
	`value` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `banned_email` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`kind` text(20) NOT NULL,
	`value` text(255) NOT NULL,
	`pattern` text(255) NOT NULL,
	`reason` text(1000),
	`createdByUserId` text(255)
);
--> statement-breakpoint
CREATE TABLE `cms_entry_media` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`entryId` text NOT NULL,
	`mediaId` text NOT NULL,
	`position` integer,
	`caption` text,
	CONSTRAINT `fk_cms_entry_media_entryId_cms_entry_id_fk` FOREIGN KEY (`entryId`) REFERENCES `cms_entry`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_cms_entry_media_mediaId_cms_media_id_fk` FOREIGN KEY (`mediaId`) REFERENCES `cms_media`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `cms_entry` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`collection` text NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`fields` text DEFAULT '{}' NOT NULL,
	`slug` text NOT NULL,
	`seoDescription` text,
	`status` text DEFAULT 'draft' NOT NULL,
	`publishedAt` integer,
	`featuredImageId` text,
	`createdBy` text NOT NULL,
	`locale` text DEFAULT 'en' NOT NULL,
	`sourceContentHashes` text,
	CONSTRAINT `fk_cms_entry_featuredImageId_cms_media_id_fk` FOREIGN KEY (`featuredImageId`) REFERENCES `cms_media`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_cms_entry_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `cms_entry_tag` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`entryId` text NOT NULL,
	`tagId` text NOT NULL,
	CONSTRAINT `fk_cms_entry_tag_entryId_cms_entry_id_fk` FOREIGN KEY (`entryId`) REFERENCES `cms_entry`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_cms_entry_tag_tagId_cms_tag_id_fk` FOREIGN KEY (`tagId`) REFERENCES `cms_tag`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `cms_entry_version` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`entryId` text NOT NULL,
	`versionNumber` integer NOT NULL,
	`title` text NOT NULL,
	`content` text NOT NULL,
	`fields` text DEFAULT '{}' NOT NULL,
	`slug` text NOT NULL,
	`seoDescription` text,
	`status` text NOT NULL,
	`publishedAt` integer,
	`featuredImageId` text,
	`createdBy` text NOT NULL,
	CONSTRAINT `fk_cms_entry_version_entryId_cms_entry_id_fk` FOREIGN KEY (`entryId`) REFERENCES `cms_entry`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_cms_entry_version_featuredImageId_cms_media_id_fk` FOREIGN KEY (`featuredImageId`) REFERENCES `cms_media`(`id`) ON DELETE SET NULL,
	CONSTRAINT `fk_cms_entry_version_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `cms_media` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`fileName` text NOT NULL,
	`mimeType` text NOT NULL,
	`sizeInBytes` integer NOT NULL,
	`bucketKey` text NOT NULL,
	`width` integer,
	`height` integer,
	`alt` text,
	`uploadedBy` text NOT NULL,
	CONSTRAINT `fk_cms_media_uploadedBy_user_id_fk` FOREIGN KEY (`uploadedBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `cms_navigation_item` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`navigationKey` text NOT NULL,
	`parentId` text,
	`nodeType` text NOT NULL,
	`title` text NOT NULL,
	`titleTranslations` text,
	`icon` text,
	`iconBody` text,
	`iconColor` text,
	`entryId` text,
	`slugSegment` text,
	`resolvedPath` text,
	`sortOrder` integer DEFAULT 0 NOT NULL,
	CONSTRAINT `fk_cms_navigation_item_entryId_cms_entry_id_fk` FOREIGN KEY (`entryId`) REFERENCES `cms_entry`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `cms_navigation_redirect` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`navigationKey` text NOT NULL,
	`fromPath` text NOT NULL,
	`toPath` text NOT NULL,
	`statusCode` integer DEFAULT 307 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cms_tag` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`slug` text NOT NULL,
	`description` text,
	`color` text,
	`locale` text DEFAULT 'en' NOT NULL,
	`createdBy` text NOT NULL,
	CONSTRAINT `fk_cms_tag_createdBy_user_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `feature_override_change` (
	`key` text NOT NULL,
	`revision` integer NOT NULL,
	`previousValue` integer,
	`value` integer,
	`reason` text(1000) NOT NULL,
	`actorId` text(255) NOT NULL,
	`changedAt` text NOT NULL,
	CONSTRAINT `feature_override_change_pk` PRIMARY KEY(`key`, `revision`)
);
--> statement-breakpoint
CREATE TABLE `feature_override` (
	`key` text PRIMARY KEY,
	`overrideValue` integer,
	`revision` integer NOT NULL,
	`updatedAt` text NOT NULL,
	`updatedByUserId` text(255) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `oauth_app` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`clientId` text NOT NULL,
	`ownerUserId` text,
	`ownerTeamId` text,
	`name` text,
	`logoUri` text,
	`redirectUris` text,
	`tokenEndpointAuthMethod` text,
	`secretHash` text,
	`registrationSource` text,
	`verifiedAt` integer,
	`lastRenewedAt` integer,
	CONSTRAINT `fk_oauth_app_ownerUserId_user_id_fk` FOREIGN KEY (`ownerUserId`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_oauth_app_ownerTeamId_team_id_fk` FOREIGN KEY (`ownerTeamId`) REFERENCES `team`(`id`)
);
--> statement-breakpoint
CREATE TABLE `passkey_credential` (
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`name` text(255),
	`credentialID` text NOT NULL,
	`publicKey` text NOT NULL,
	`counter` integer NOT NULL,
	`deviceType` text NOT NULL,
	`backedUp` integer NOT NULL,
	`transports` text,
	`aaguid` text,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_passkey_credential_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `scheduled_job` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`type` text NOT NULL,
	`dedupeKey` text NOT NULL,
	`payload` text NOT NULL,
	`runAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `team_invitation` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`email` text(255) NOT NULL,
	`roleId` text NOT NULL,
	`isSystemRole` integer DEFAULT 1 NOT NULL,
	`token` text(255) NOT NULL,
	`invitedBy` text NOT NULL,
	`expiresAt` integer NOT NULL,
	`acceptedAt` integer,
	`acceptedBy` text,
	CONSTRAINT `fk_team_invitation_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`),
	CONSTRAINT `fk_team_invitation_invitedBy_user_id_fk` FOREIGN KEY (`invitedBy`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_team_invitation_acceptedBy_user_id_fk` FOREIGN KEY (`acceptedBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `team_membership` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`userId` text NOT NULL,
	`roleId` text NOT NULL,
	`isSystemRole` integer DEFAULT 1 NOT NULL,
	`invitedBy` text,
	`invitedAt` integer,
	`joinedAt` integer,
	`expiresAt` integer,
	`isActive` integer DEFAULT 1 NOT NULL,
	CONSTRAINT `fk_team_membership_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`),
	CONSTRAINT `fk_team_membership_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_team_membership_invitedBy_user_id_fk` FOREIGN KEY (`invitedBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `team_role` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`name` text(255) NOT NULL,
	`description` text(1000),
	`permissions` text NOT NULL,
	`metadata` text(5000),
	`isEditable` integer DEFAULT 1 NOT NULL,
	CONSTRAINT `fk_team_role_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`)
);
--> statement-breakpoint
CREATE TABLE `team` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`name` text(255) NOT NULL,
	`slug` text(255) NOT NULL,
	`personalOwnerId` text(255),
	`description` text(1000),
	`avatarUrl` text(600),
	`settings` text(10000),
	`billingEmail` text(255),
	`subscriptionPlanId` text(100) DEFAULT 'free',
	`planExpiresAt` integer,
	`stripeCustomerId` text(255),
	`stripeSubscriptionId` text(255),
	`subscriptionStatus` text(50),
	`subscriptionInterval` text(10),
	`subscriptionAddonIds` text,
	`cancelAtPeriodEnd` integer DEFAULT 0 NOT NULL,
	`trialUsedAt` integer
);
--> statement-breakpoint
CREATE TABLE `team_trial_reservation` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`teamId` text NOT NULL,
	`setupIntentId` text NOT NULL,
	`planId` text NOT NULL,
	`interval` text NOT NULL,
	`customerId` text NOT NULL,
	`paymentMethodId` text NOT NULL,
	`priceId` text NOT NULL,
	`trialDays` integer NOT NULL,
	`stripeSubscriptionId` text,
	`orphanedSubscriptionId` text,
	`lastError` text,
	`lastRecoveryAt` integer,
	CONSTRAINT `fk_team_trial_reservation_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_team_trial_reservation_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`)
);
--> statement-breakpoint
CREATE TABLE `user_ban_event` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`userId` text NOT NULL,
	`action` text(20) NOT NULL,
	`internalReason` text(1000) NOT NULL,
	`externalReason` text(1000),
	`actorUserId` text(255),
	`noticeQueuedAt` integer,
	`cancelledSubscriptionCount` integer,
	CONSTRAINT `fk_user_ban_event_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `user` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer DEFAULT 0,
	`id` text PRIMARY KEY,
	`firstName` text(255),
	`lastName` text(255),
	`email` text(255),
	`name` text(511),
	`role` text NOT NULL,
	`emailVerified` integer,
	`emailVerifiedAt` integer,
	`signUpIpAddress` text(100),
	`avatar` text(600),
	`preferredLocale` text(10),
	`trialUsedAt` integer,
	`lastActiveAt` integer,
	`bannedAt` integer
);
--> statement-breakpoint
CREATE TABLE `billing_allocation` (
	`allocationId` text PRIMARY KEY,
	`operationId` text NOT NULL,
	`bucketId` text NOT NULL,
	`amount` integer NOT NULL,
	`consumed` integer NOT NULL,
	CONSTRAINT `fk_billing_allocation_operationId_billing_operation_operationId_fk` FOREIGN KEY (`operationId`) REFERENCES `billing_operation`(`operationId`),
	CONSTRAINT `fk_billing_allocation_bucketId_billing_bucket_bucketId_fk` FOREIGN KEY (`bucketId`) REFERENCES `billing_bucket`(`bucketId`)
);
--> statement-breakpoint
CREATE TABLE `billing_balance` (
	`balanceId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`kind` text NOT NULL,
	`definitionId` text NOT NULL,
	`unit` text NOT NULL,
	`periodStart` integer,
	`periodEnd` integer,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_bucket` (
	`bucketId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`balanceId` text NOT NULL,
	`grantId` text NOT NULL,
	`kind` text NOT NULL,
	`definitionId` text NOT NULL,
	`definitionRevision` integer NOT NULL,
	`unit` text NOT NULL,
	`available` integer NOT NULL,
	`held` integer NOT NULL,
	`consumed` integer NOT NULL,
	`expired` integer NOT NULL,
	`reversed` integer NOT NULL,
	`startsAt` integer NOT NULL,
	`expiresAt` integer,
	`periodStart` integer,
	`periodEnd` integer,
	`revoked` integer NOT NULL,
	`version` integer NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_billing_bucket_balanceId_billing_balance_balanceId_fk` FOREIGN KEY (`balanceId`) REFERENCES `billing_balance`(`balanceId`),
	CONSTRAINT `fk_billing_bucket_grantId_billing_grant_grantId_fk` FOREIGN KEY (`grantId`) REFERENCES `billing_grant`(`grantId`)
);
--> statement-breakpoint
CREATE TABLE `billing_commerce_request` (
	`id` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`requestKey` text NOT NULL,
	`parameters` text NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_event` (
	`sequence` integer PRIMARY KEY AUTOINCREMENT,
	`eventId` text NOT NULL,
	`schemaVersion` integer NOT NULL,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`requestKey` text NOT NULL,
	`type` text NOT NULL,
	`operationId` text,
	`grantId` text,
	`actorKind` text NOT NULL,
	`actorId` text NOT NULL,
	`reason` text NOT NULL,
	`correlationId` text NOT NULL,
	`sourceKey` text,
	`sourceId` text,
	`packageId` text,
	`packageRevision` integer,
	`meterId` text,
	`meterRevision` integer,
	`fulfillmentId` text,
	`change` text NOT NULL,
	`occurredAt` integer NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_fulfillment_attempt` (
	`id` text PRIMARY KEY,
	`fulfillmentId` text NOT NULL,
	`requestKey` text NOT NULL,
	`actorId` text NOT NULL,
	`reason` text NOT NULL,
	`startedAt` integer NOT NULL,
	`endedAt` integer,
	`outcome` text NOT NULL,
	`code` text,
	CONSTRAINT `fk_billing_fulfillment_attempt_fulfillmentId_billing_fulfillment_id_fk` FOREIGN KEY (`fulfillmentId`) REFERENCES `billing_fulfillment`(`id`)
);
--> statement-breakpoint
CREATE TABLE `billing_fulfillment` (
	`id` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`effectKey` text NOT NULL,
	`sourceId` text NOT NULL,
	`sourceKind` text NOT NULL,
	`effectSnapshot` text NOT NULL,
	`packageId` text NOT NULL,
	`packageRevision` integer NOT NULL,
	`effectId` text NOT NULL,
	`dueAt` integer NOT NULL,
	`expiresAt` integer,
	`status` text NOT NULL,
	`grantId` text,
	`code` text,
	`nextAttemptAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_grant` (
	`grantId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`sourceRecordId` text NOT NULL,
	`sourceKey` text NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`effectId` text NOT NULL,
	`packageId` text NOT NULL,
	`packageRevision` integer NOT NULL,
	`kind` text NOT NULL,
	`definitionId` text NOT NULL,
	`definitionRevision` integer NOT NULL,
	`unit` text NOT NULL,
	`amount` integer NOT NULL,
	`mode` text NOT NULL,
	`startsAt` integer NOT NULL,
	`expiresAt` integer,
	`periodStart` integer,
	`periodEnd` integer,
	`revokedAt` integer,
	`version` integer NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_billing_grant_sourceRecordId_billing_source_sourceRecordId_fk` FOREIGN KEY (`sourceRecordId`) REFERENCES `billing_source`(`sourceRecordId`)
);
--> statement-breakpoint
CREATE TABLE `billing_ledger` (
	`entryId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`eventId` text NOT NULL,
	`bucketId` text NOT NULL,
	`operationId` text,
	`availableDelta` integer NOT NULL,
	`heldDelta` integer NOT NULL,
	`consumedDelta` integer NOT NULL,
	`expiredDelta` integer NOT NULL,
	`reversedDelta` integer NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_billing_ledger_eventId_billing_event_eventId_fk` FOREIGN KEY (`eventId`) REFERENCES `billing_event`(`eventId`),
	CONSTRAINT `fk_billing_ledger_bucketId_billing_bucket_bucketId_fk` FOREIGN KEY (`bucketId`) REFERENCES `billing_bucket`(`bucketId`)
);
--> statement-breakpoint
CREATE TABLE `billing_operation` (
	`operationId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`requestKey` text NOT NULL,
	`businessOperation` text NOT NULL,
	`actorKind` text NOT NULL,
	`actorId` text NOT NULL,
	`correlationId` text NOT NULL,
	`meterId` text NOT NULL,
	`meterRevision` integer NOT NULL,
	`upperBound` integer NOT NULL,
	`actualUsage` integer,
	`charges` text NOT NULL,
	`settledCharges` text NOT NULL,
	`state` text NOT NULL,
	`evidence` text,
	`version` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_payment_fact` (
	`id` text PRIMARY KEY,
	`purchaseId` text NOT NULL,
	`provider` text NOT NULL,
	`accountId` text NOT NULL,
	`providerMode` text NOT NULL,
	`eventId` text NOT NULL,
	`objectId` text NOT NULL,
	`coverageKey` text NOT NULL,
	`status` text NOT NULL,
	`coverageStart` integer NOT NULL,
	`coverageEnd` integer,
	`anchor` integer NOT NULL,
	`occurredAt` integer NOT NULL,
	`fact` text NOT NULL,
	`processedAt` integer,
	`nextAttemptAt` integer,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_billing_payment_fact_purchaseId_billing_purchase_id_fk` FOREIGN KEY (`purchaseId`) REFERENCES `billing_purchase`(`id`)
);
--> statement-breakpoint
CREATE TABLE `billing_purchase` (
	`id` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`actorId` text NOT NULL,
	`reason` text NOT NULL,
	`requestKey` text NOT NULL,
	`requestPayload` text NOT NULL,
	`productId` text NOT NULL,
	`productRevision` integer NOT NULL,
	`bindingSnapshot` text NOT NULL,
	`discountSnapshot` text,
	`quantity` integer NOT NULL,
	`provider` text NOT NULL,
	`accountId` text NOT NULL,
	`providerMode` text NOT NULL,
	`status` text NOT NULL,
	`checkoutSessionId` text,
	`checkoutUrl` text,
	`customerId` text,
	`subscriptionId` text,
	`subscriptionItemId` text,
	`cancelAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_receipt` (
	`receiptId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`requestKey` text NOT NULL,
	`command` text NOT NULL,
	`result` text NOT NULL,
	`guard` integer NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_source` (
	`sourceRecordId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`sourceKey` text NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`parameters` text NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `billing_review` (
	`id` text PRIMARY KEY,
	`subjectKind` text NOT NULL,
	`subjectId` text NOT NULL,
	`scopeKey` text NOT NULL,
	`workspaceId` text NOT NULL,
	`resourceKind` text,
	`resourceId` text,
	`actorId` text NOT NULL,
	`requestKey` text NOT NULL,
	`parameters` text NOT NULL,
	`reason` text NOT NULL,
	`decision` text NOT NULL,
	`result` text NOT NULL,
	`linkedActionKind` text,
	`linkedActionId` text,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_attachment` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`messageId` text NOT NULL,
	`generation` text NOT NULL,
	`partOrdinal` integer NOT NULL,
	`filename` text,
	`contentType` text NOT NULL,
	`bytes` integer NOT NULL,
	`disposition` text NOT NULL,
	`contentId` text,
	`bucketKey` text NOT NULL,
	CONSTRAINT `fk_email_attachment_messageId_email_message_id_fk` FOREIGN KEY (`messageId`) REFERENCES `email_message`(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_attempt` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`messageId` text NOT NULL,
	`attemptNo` integer NOT NULL,
	`claimToken` text NOT NULL,
	`startedAt` integer NOT NULL,
	`finishedAt` integer,
	`outcome` text NOT NULL,
	`providerMessageId` text,
	`errorCode` text,
	`retryAfter` integer,
	CONSTRAINT `fk_email_attempt_messageId_email_message_id_fk` FOREIGN KEY (`messageId`) REFERENCES `email_message`(`id`)
);
--> statement-breakpoint
CREATE TABLE `email_conversation` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`mailboxKey` text NOT NULL,
	`replyToken` text NOT NULL,
	`externalAddress` text,
	`subject` text,
	`lastActivityAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `email_delivery_event` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`accountId` text NOT NULL,
	`eventId` text NOT NULL,
	`providerMessageId` text NOT NULL,
	`recipient` text NOT NULL,
	`type` text NOT NULL,
	`providerTimestamp` integer NOT NULL,
	`terminal` integer NOT NULL,
	`reasonCode` text,
	`attemptId` text,
	`observedAt` integer NOT NULL,
	CONSTRAINT `fk_email_delivery_event_attemptId_email_attempt_id_fk` FOREIGN KEY (`attemptId`) REFERENCES `email_attempt`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `email_message` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`mailboxKey` text NOT NULL,
	`direction` text NOT NULL,
	`purpose` text NOT NULL,
	`activityType` text,
	`conversationId` text,
	`ingestToken` text,
	`ingestDedupeKey` text,
	`rawFingerprint` text,
	`envelopeFrom` text,
	`envelopeTo` text,
	`headerFrom` text,
	`replyAddress` text,
	`recipientAddress` text,
	`maskedRecipient` text,
	`matchedUserId` text,
	`sourceKind` text,
	`sourceId` text,
	`requestKey` text,
	`subject` text,
	`rfcMessageId` text,
	`inReplyTo` text,
	`references` text NOT NULL,
	`rawKey` text,
	`preparedKey` text,
	`bodyKey` text,
	`bodyState` text NOT NULL,
	`bodyGeneration` text,
	`parseLeaseUntil` integer,
	`parseAttempts` integer NOT NULL,
	`parseFailureCode` text,
	`submission` text,
	`delivery` text,
	`providerMessageId` text,
	`failureCode` text,
	`sendGeneration` integer NOT NULL,
	`activeAttemptToken` text,
	`workKind` text,
	`nextWorkAt` integer,
	`dispatchAfter` integer,
	`dispatchCount` integer NOT NULL,
	`receivedAt` integer,
	`acceptedAt` integer,
	`contentExpiresAt` integer NOT NULL,
	`purgingAt` integer,
	`complainedAt` integer,
	`purgeKeys` text,
	CONSTRAINT `fk_email_message_conversationId_email_conversation_id_fk` FOREIGN KEY (`conversationId`) REFERENCES `email_conversation`(`id`),
	CONSTRAINT `fk_email_message_matchedUserId_user_id_fk` FOREIGN KEY (`matchedUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `email_request` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`id` text PRIMARY KEY,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`requestKey` text NOT NULL,
	`requestedAt` text NOT NULL,
	`commandKind` text NOT NULL,
	`messageId` text,
	`originalMessageId` text NOT NULL,
	`originalConversationId` text,
	`preparedKey` text,
	`acceptedAt` integer NOT NULL,
	`retiredAt` integer,
	CONSTRAINT `fk_email_request_messageId_email_message_id_fk` FOREIGN KEY (`messageId`) REFERENCES `email_message`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `feedback_contact` (
	`id` text PRIMARY KEY,
	`requestKey` text(36) NOT NULL,
	`feedbackId` text NOT NULL,
	`actorUserId` text(255) NOT NULL,
	`channel` text NOT NULL,
	`recipientEmail` text(255),
	`recipientUserId` text,
	`acceptanceState` text NOT NULL,
	`targetId` text(255),
	`lastErrorCode` text(255),
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	CONSTRAINT `fk_feedback_contact_feedbackId_feedback_submission_id_fk` FOREIGN KEY (`feedbackId`) REFERENCES `feedback_submission`(`id`),
	CONSTRAINT `fk_feedback_contact_recipientUserId_user_id_fk` FOREIGN KEY (`recipientUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `feedback_submission` (
	`id` text PRIMARY KEY,
	`submissionKey` text(36) NOT NULL,
	`message` text(4000) NOT NULL,
	`contactEmail` text(255),
	`userId` text,
	`sourcePath` text(512),
	`source` text NOT NULL,
	`locale` text(10) NOT NULL,
	`state` text NOT NULL,
	`revision` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`handledAt` integer,
	`handledByUserId` text(255),
	CONSTRAINT `fk_feedback_submission_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `notification_receipt` (
	`notificationId` text NOT NULL,
	`userId` text NOT NULL,
	`createdAt` integer NOT NULL,
	`readAt` integer,
	CONSTRAINT `notification_receipt_pk` PRIMARY KEY(`notificationId`, `userId`),
	CONSTRAINT `fk_notification_receipt_notificationId_notification_id_fk` FOREIGN KEY (`notificationId`) REFERENCES `notification`(`id`) ON DELETE CASCADE,
	CONSTRAINT `fk_notification_receipt_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `notification` (
	`id` text PRIMARY KEY,
	`createdAt` integer NOT NULL,
	`sourceNamespace` text NOT NULL,
	`requestKey` text NOT NULL,
	`requestedAt` integer NOT NULL,
	`recipients` text NOT NULL,
	`category` text NOT NULL,
	`content` text NOT NULL,
	`explicitExpiresAt` integer,
	`expiresAt` integer NOT NULL,
	`publishedAt` integer,
	`recipientCount` integer NOT NULL,
	`actorUserId` text,
	`feedbackId` text,
	`contactId` text,
	`retainUntil` integer NOT NULL,
	CONSTRAINT `fk_notification_actorUserId_user_id_fk` FOREIGN KEY (`actorUserId`) REFERENCES `user`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `analytics_context` (
	`id` text PRIMARY KEY,
	`token` text NOT NULL,
	`userId` text,
	`clientId` text,
	`sessionId` text,
	`consentRevision` text NOT NULL,
	`capturedAt` integer NOT NULL,
	`expiresAt` integer NOT NULL,
	`revokedAt` integer,
	`purgeAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `analytics_outbox` (
	`id` text PRIMARY KEY,
	`sourceKey` text NOT NULL,
	`eventName` text NOT NULL,
	`event` text,
	`sourceSurface` text NOT NULL,
	`contextId` text,
	`consentRevision` text,
	`occurredAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`mappingVersion` integer NOT NULL,
	`state` text NOT NULL,
	`reason` text,
	`attempts` integer NOT NULL,
	`nextAttemptAt` integer,
	`dispatchAfter` integer,
	`claimToken` text,
	`claimUntil` integer,
	`diagnosticUntil` integer NOT NULL,
	`purgeAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `analytics_source_context` (
	`id` text PRIMARY KEY,
	`sourceKey` text NOT NULL,
	`contextId` text NOT NULL,
	`expiresAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `commerce_payment_history` (
	`id` text PRIMARY KEY,
	`provider` text NOT NULL,
	`accountId` text NOT NULL,
	`providerMode` text NOT NULL,
	`buyerId` text NOT NULL,
	`customerIds` text NOT NULL,
	`customerIndex` integer NOT NULL,
	`scanId` text NOT NULL,
	`stage` text NOT NULL,
	`cursor` text,
	`startedAt` integer NOT NULL,
	`completeThrough` integer,
	`reviewReason` text,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `commerce_payment_snapshot` (
	`id` text PRIMARY KEY,
	`provider` text NOT NULL,
	`accountId` text NOT NULL,
	`providerMode` text NOT NULL,
	`paymentId` text NOT NULL,
	`eventId` text NOT NULL,
	`buyerId` text,
	`workspaceId` text NOT NULL,
	`eventCreatedAt` integer NOT NULL,
	`observedAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`snapshot` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promotion_campaign_revision` (
	`revisionId` text PRIMARY KEY,
	`campaignId` text NOT NULL,
	`revision` integer NOT NULL,
	`terms` text NOT NULL,
	`publishedAt` integer NOT NULL,
	CONSTRAINT `fk_promotion_campaign_revision_campaignId_promotion_campaign_campaignId_fk` FOREIGN KEY (`campaignId`) REFERENCES `promotion_campaign`(`campaignId`)
);
--> statement-breakpoint
CREATE TABLE `promotion_campaign` (
	`campaignId` text PRIMARY KEY,
	`state` text NOT NULL,
	`draft` text NOT NULL,
	`draftVersion` integer NOT NULL,
	`activeRevision` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promotion_checkout_admission` (
	`admissionId` text PRIMARY KEY,
	`scopeKey` text NOT NULL,
	`requestKey` text NOT NULL,
	`requestPayload` text NOT NULL,
	`checkoutContext` text,
	`snapshot` text,
	`createdAt` integer NOT NULL,
	`providerObjectId` text
);
--> statement-breakpoint
CREATE TABLE `promotion_claim` (
	`claimId` text PRIMARY KEY,
	`campaignId` text NOT NULL,
	`campaignRevision` integer NOT NULL,
	`ruleKey` text NOT NULL,
	`actorUserId` text NOT NULL,
	`targetUserId` text NOT NULL,
	`workspaceId` text NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`periodKey` text NOT NULL,
	`admissionKey` text NOT NULL,
	`requestKey` text NOT NULL,
	`parameters` text NOT NULL,
	`codeId` text,
	`budgetUnits` integer NOT NULL,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_promotion_claim_campaignId_promotion_campaign_campaignId_fk` FOREIGN KEY (`campaignId`) REFERENCES `promotion_campaign`(`campaignId`)
);
--> statement-breakpoint
CREATE TABLE `promotion_code_batch` (
	`batchId` text PRIMARY KEY,
	`campaignId` text NOT NULL,
	`ruleKey` text NOT NULL,
	`label` text NOT NULL,
	`issuanceActorUserId` text,
	`issuanceRequestKey` text,
	`count` integer NOT NULL,
	`maximumClaims` integer NOT NULL,
	`disabledAt` integer,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_promotion_code_batch_campaignId_promotion_campaign_campaignId_fk` FOREIGN KEY (`campaignId`) REFERENCES `promotion_campaign`(`campaignId`)
);
--> statement-breakpoint
CREATE TABLE `promotion_code` (
	`codeId` text PRIMARY KEY,
	`batchId` text NOT NULL,
	`campaignId` text NOT NULL,
	`ruleKey` text NOT NULL,
	`code` text NOT NULL,
	`maximumClaims` integer NOT NULL,
	`maximumUserClaims` integer NOT NULL,
	`startsAt` integer NOT NULL,
	`endsAt` integer NOT NULL,
	`disabledAt` integer,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_promotion_code_batchId_promotion_code_batch_batchId_fk` FOREIGN KEY (`batchId`) REFERENCES `promotion_code_batch`(`batchId`),
	CONSTRAINT `fk_promotion_code_campaignId_promotion_campaign_campaignId_fk` FOREIGN KEY (`campaignId`) REFERENCES `promotion_campaign`(`campaignId`)
);
--> statement-breakpoint
CREATE TABLE `promotion_discount_resource` (
	`operationId` text PRIMARY KEY,
	`accountId` text NOT NULL,
	`mode` text NOT NULL,
	`requestKey` text NOT NULL,
	`revisionId` text NOT NULL,
	`kind` text NOT NULL,
	`specification` text NOT NULL,
	`providerIdempotencyKey` text NOT NULL,
	`providerObjectId` text,
	`couponResourceId` text,
	`desiredState` text NOT NULL,
	`status` text NOT NULL,
	`providerSnapshot` text,
	`lastError` text,
	`leaseToken` text,
	`leaseUntil` integer,
	`firstAttemptAt` integer,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`verifiedAt` integer,
	`version` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promotion_enrollment` (
	`enrollmentId` text PRIMARY KEY,
	`userId` text NOT NULL,
	`campaignId` text NOT NULL,
	`ruleKey` text NOT NULL,
	`campaignRevision` integer NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`targetUserId` text NOT NULL,
	`workspaceId` text NOT NULL,
	`startsAt` integer NOT NULL,
	`paymentsUntil` integer,
	`claimId` text,
	`rejectionCode` text,
	`createdAt` integer NOT NULL,
	CONSTRAINT `fk_promotion_enrollment_campaignId_promotion_campaign_campaignId_fk` FOREIGN KEY (`campaignId`) REFERENCES `promotion_campaign`(`campaignId`)
);
--> statement-breakpoint
CREATE TABLE `promotion_referral_code` (
	`referralCodeId` text PRIMARY KEY,
	`userId` text NOT NULL,
	`workspaceId` text NOT NULL,
	`code` text NOT NULL,
	`createdAt` integer NOT NULL,
	`revokedAt` integer
);
--> statement-breakpoint
CREATE TABLE `promotion_referral_payment_recovery` (
	`id` text PRIMARY KEY,
	`buyerUserId` text NOT NULL,
	`lastAttemptAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promotion_referral_payment_scope` (
	`id` text PRIMARY KEY,
	`enrollmentId` text NOT NULL,
	`providerScope` text NOT NULL,
	`createdAt` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `promotion_referral_payment` (
	`id` text PRIMARY KEY,
	`identity` text NOT NULL,
	`enrollmentId` text NOT NULL,
	`buyerUserId` text NOT NULL,
	`canonicalPaymentId` text NOT NULL,
	`receipt` text NOT NULL,
	`version` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`recoverAt` integer
);
--> statement-breakpoint
CREATE TABLE `promotion_registration` (
	`registrationId` text PRIMARY KEY,
	`userId` text NOT NULL,
	`method` text NOT NULL,
	`registeredAt` integer NOT NULL,
	`verifiedAt` integer,
	`personalWorkspaceId` text,
	`referrerUserId` text,
	`referrerWorkspaceId` text,
	`referralCode` text,
	`offersJson` text,
	`processedAt` integer,
	`lastAttemptAt` integer
);
--> statement-breakpoint
CREATE TABLE `promotion_reward` (
	`rewardId` text PRIMARY KEY,
	`claimId` text NOT NULL,
	`campaignId` text NOT NULL,
	`campaignRevision` integer NOT NULL,
	`ruleKey` text NOT NULL,
	`sourceKind` text NOT NULL,
	`sourceId` text NOT NULL,
	`targetUserId` text NOT NULL,
	`workspaceId` text NOT NULL,
	`packageId` text NOT NULL,
	`packageRevision` integer NOT NULL,
	`quantity` integer NOT NULL,
	`budgetUnits` integer NOT NULL,
	`startsAt` integer NOT NULL,
	`expiresAt` integer,
	`occurrence` integer NOT NULL,
	`status` text NOT NULL,
	`fulfillmentIds` text NOT NULL,
	`lastError` text,
	`attemptCount` integer NOT NULL,
	`nextAttemptAt` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`canceledAt` integer,
	CONSTRAINT `fk_promotion_reward_claimId_promotion_claim_claimId_fk` FOREIGN KEY (`claimId`) REFERENCES `promotion_claim`(`claimId`)
);
--> statement-breakpoint
CREATE INDEX `auth_account_user_idx` ON `auth_account` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `auth_account_identity_unique` ON `auth_account` (`providerId`,`accountId`);--> statement-breakpoint
CREATE INDEX `api_key_event_key_time_idx` ON `api_key_event` (`keyId`,`occurredAt`);--> statement-breakpoint
CREATE INDEX `api_key_event_user_time_idx` ON `api_key_event` (`userId`,`occurredAt`);--> statement-breakpoint
CREATE INDEX `api_key_event_team_time_idx` ON `api_key_event` (`teamId`,`occurredAt`);--> statement-breakpoint
CREATE INDEX `api_key_event_time_idx` ON `api_key_event` (`occurredAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `api_key_key_hash_unique` ON `api_key` (`keyHash`);--> statement-breakpoint
CREATE INDEX `api_key_user_id_idx` ON `api_key` (`userId`);--> statement-breakpoint
CREATE INDEX `api_key_team_id_idx` ON `api_key` (`teamId`);--> statement-breakpoint
CREATE UNIQUE INDEX `auth_session_token_unique` ON `auth_session` (`token`);--> statement-breakpoint
CREATE INDEX `auth_session_user_idx` ON `auth_session` (`userId`);--> statement-breakpoint
CREATE INDEX `auth_session_expires_idx` ON `auth_session` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `auth_verification_identifier_idx` ON `auth_verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `auth_verification_expires_idx` ON `auth_verification` (`expiresAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `banned_email_kind_value_unique` ON `banned_email` (`kind`,`value`);--> statement-breakpoint
CREATE INDEX `banned_email_created_at_idx` ON `banned_email` (`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_media_media_entry_idx` ON `cms_entry_media` (`mediaId`,`entryId`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entry_media_entry_media_unique` ON `cms_entry_media` (`entryId`,`mediaId`);--> statement-breakpoint
CREATE INDEX `cms_entry_status_idx` ON `cms_entry` (`status`);--> statement-breakpoint
CREATE INDEX `cms_entry_slug_idx` ON `cms_entry` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entry_collection_slug_locale_unique` ON `cms_entry` (`collection`,`slug`,`locale`);--> statement-breakpoint
CREATE INDEX `cms_entry_collection_locale_status_created_at_idx` ON `cms_entry` (`collection`,`locale`,`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_created_by_status_idx` ON `cms_entry` (`createdBy`,`status`);--> statement-breakpoint
CREATE INDEX `cms_entry_created_at_idx` ON `cms_entry` (`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_collection_status_created_at_idx` ON `cms_entry` (`collection`,`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_collection_created_at_idx` ON `cms_entry` (`collection`,`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_collection_locale_created_at_idx` ON `cms_entry` (`collection`,`locale`,`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_entry_featured_image_idx` ON `cms_entry` (`featuredImageId`);--> statement-breakpoint
CREATE INDEX `cms_entry_tag_tag_entry_idx` ON `cms_entry_tag` (`tagId`,`entryId`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_entry_tag_unique` ON `cms_entry_tag` (`entryId`,`tagId`);--> statement-breakpoint
CREATE INDEX `cms_entry_version_entry_id_version_idx` ON `cms_entry_version` (`entryId`,`versionNumber`);--> statement-breakpoint
CREATE INDEX `cms_media_mime_type_idx` ON `cms_media` (`mimeType`);--> statement-breakpoint
CREATE INDEX `cms_media_created_at_idx` ON `cms_media` (`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_media_uploaded_by_idx` ON `cms_media` (`uploadedBy`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_media_bucketKey_unique` ON `cms_media` (`bucketKey`);--> statement-breakpoint
CREATE INDEX `cms_navigation_item_site_sort_idx` ON `cms_navigation_item` (`navigationKey`,`sortOrder`,`createdAt`);--> statement-breakpoint
CREATE INDEX `cms_navigation_item_parent_id_idx` ON `cms_navigation_item` (`parentId`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_navigation_item_site_path_unique` ON `cms_navigation_item` (`navigationKey`,`resolvedPath`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_navigation_item_site_parent_sort_order_unique` ON `cms_navigation_item` (`navigationKey`,`parentId`,`sortOrder`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_navigation_item_site_entry_unique` ON `cms_navigation_item` (`navigationKey`,`entryId`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_navigation_redirect_site_from_path_unique` ON `cms_navigation_redirect` (`navigationKey`,`fromPath`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_tag_name_locale_unique` ON `cms_tag` (`name`,`locale`);--> statement-breakpoint
CREATE UNIQUE INDEX `cms_tag_slug_locale_unique` ON `cms_tag` (`slug`,`locale`);--> statement-breakpoint
CREATE INDEX `cms_tag_locale_created_at_idx` ON `cms_tag` (`locale`,`createdAt`);--> statement-breakpoint
CREATE INDEX `feature_override_change_changed_at_idx` ON `feature_override_change` (`changedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `oauth_app_client_id_unique` ON `oauth_app` (`clientId`);--> statement-breakpoint
CREATE INDEX `oauth_app_verified_at_idx` ON `oauth_app` (`verifiedAt`);--> statement-breakpoint
CREATE INDEX `oauth_app_source_verified_updated_at_idx` ON `oauth_app` (`registrationSource`,`verifiedAt`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `passkey_user_id_idx` ON `passkey_credential` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credential_id_unique` ON `passkey_credential` (`credentialID`);--> statement-breakpoint
CREATE INDEX `scheduled_job_run_at_idx` ON `scheduled_job` (`runAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `scheduled_job_type_dedupe_key_unique` ON `scheduled_job` (`type`,`dedupeKey`);--> statement-breakpoint
CREATE INDEX `team_invitation_team_pending_idx` ON `team_invitation` (`teamId`,`acceptedAt`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `team_invitation_email_pending_idx` ON `team_invitation` (`email`,`acceptedAt`,`expiresAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_invitation_team_email_pending_unique` ON `team_invitation` (`teamId`,`email`) WHERE "team_invitation"."acceptedAt" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `team_invitation_token_unique` ON `team_invitation` (`token`);--> statement-breakpoint
CREATE INDEX `team_invitation_invited_by_idx` ON `team_invitation` (`invitedBy`);--> statement-breakpoint
CREATE INDEX `team_membership_user_id_idx` ON `team_membership` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_membership_team_user_unique` ON `team_membership` (`teamId`,`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_role_team_name_unique` ON `team_role` (`teamId`,`name`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_slug_unique` ON `team` (`slug`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_personal_owner_unique` ON `team` (`personalOwnerId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_stripe_customer_id_unique` ON `team` (`stripeCustomerId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_stripe_subscription_id_unique` ON `team` (`stripeSubscriptionId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_trial_reservation_user_id_unique` ON `team_trial_reservation` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `team_trial_reservation_team_id_unique` ON `team_trial_reservation` (`teamId`);--> statement-breakpoint
CREATE INDEX `user_ban_event_user_created_at_idx` ON `user_ban_event` (`userId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `role_idx` ON `user` (`role`);--> statement-breakpoint
CREATE INDEX `user_created_at_idx` ON `user` (`createdAt`);--> statement-breakpoint
CREATE INDEX `user_banned_at_idx` ON `user` (`bannedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_allocation_operation_bucket` ON `billing_allocation` (`operationId`,`bucketId`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_bucket_grant` ON `billing_bucket` (`grantId`);--> statement-breakpoint
CREATE INDEX `billing_bucket_balance_expiry` ON `billing_bucket` (`balanceId`,`expiresAt`,`bucketId`);--> statement-breakpoint
CREATE INDEX `billing_bucket_scope_created` ON `billing_bucket` (`scopeKey`,`createdAt`,`bucketId`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_commerce_request_scope_key` ON `billing_commerce_request` (`scopeKey`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_event_identity` ON `billing_event` (`eventId`);--> statement-breakpoint
CREATE INDEX `billing_event_scope_created` ON `billing_event` (`scopeKey`,`createdAt`,`eventId`);--> statement-breakpoint
CREATE INDEX `billing_event_created` ON `billing_event` (`createdAt`,`eventId`);--> statement-breakpoint
CREATE INDEX `billing_event_occurred` ON `billing_event` (`occurredAt`,`sequence`,`eventId`);--> statement-breakpoint
CREATE INDEX `billing_event_actor_sequence` ON `billing_event` (`actorId`,`sequence`);--> statement-breakpoint
CREATE INDEX `billing_event_type_sequence` ON `billing_event` (`type`,`sequence`);--> statement-breakpoint
CREATE INDEX `billing_event_source_sequence` ON `billing_event` (`sourceId`,`sequence`);--> statement-breakpoint
CREATE INDEX `billing_event_operation_sequence` ON `billing_event` (`operationId`,`sequence`,`eventId`);--> statement-breakpoint
CREATE INDEX `billing_event_fulfillment_sequence` ON `billing_event` (`fulfillmentId`,`sequence`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_fulfillment_attempt_request` ON `billing_fulfillment_attempt` (`fulfillmentId`,`requestKey`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_attempt_started` ON `billing_fulfillment_attempt` (`fulfillmentId`,`startedAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_fulfillment_effect_key` ON `billing_fulfillment` (`effectKey`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_scope_created` ON `billing_fulfillment` (`scopeKey`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_due` ON `billing_fulfillment` (`status`,`nextAttemptAt`,`dueAt`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_status_due` ON `billing_fulfillment` (`status`,`dueAt`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_created` ON `billing_fulfillment` (`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_due_created` ON `billing_fulfillment` (`dueAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_updated` ON `billing_fulfillment` (`updatedAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_workspace_created` ON `billing_fulfillment` (`workspaceId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_fulfillment_source_created` ON `billing_fulfillment` (`sourceKind`,`sourceId`,`createdAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_grant_source_effect` ON `billing_grant` (`sourceRecordId`,`packageId`,`packageRevision`,`effectId`);--> statement-breakpoint
CREATE INDEX `billing_grant_scope_created` ON `billing_grant` (`scopeKey`,`createdAt`,`grantId`);--> statement-breakpoint
CREATE INDEX `billing_grant_workspace_created` ON `billing_grant` (`workspaceId`,`createdAt`,`grantId`);--> statement-breakpoint
CREATE INDEX `billing_grant_balance_window` ON `billing_grant` (`scopeKey`,`kind`,`definitionId`,`unit`,`periodStart`,`periodEnd`,`revokedAt`);--> statement-breakpoint
CREATE INDEX `billing_ledger_scope_created` ON `billing_ledger` (`scopeKey`,`createdAt`,`entryId`);--> statement-breakpoint
CREATE INDEX `billing_ledger_operation_created` ON `billing_ledger` (`operationId`,`createdAt`,`entryId`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_operation_scope_request` ON `billing_operation` (`scopeKey`,`requestKey`);--> statement-breakpoint
CREATE INDEX `billing_operation_scope_created` ON `billing_operation` (`scopeKey`,`createdAt`,`operationId`);--> statement-breakpoint
CREATE INDEX `billing_operation_created` ON `billing_operation` (`createdAt`,`operationId`);--> statement-breakpoint
CREATE INDEX `billing_operation_updated` ON `billing_operation` (`updatedAt`,`operationId`);--> statement-breakpoint
CREATE INDEX `billing_operation_state_updated` ON `billing_operation` (`state`,`updatedAt`,`createdAt`,`operationId`);--> statement-breakpoint
CREATE INDEX `billing_operation_workspace_created` ON `billing_operation` (`workspaceId`,`createdAt`,`operationId`);--> statement-breakpoint
CREATE INDEX `billing_operation_workspace_updated` ON `billing_operation` (`workspaceId`,`updatedAt`,`operationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_payment_event_object` ON `billing_payment_fact` (`provider`,`accountId`,`providerMode`,`eventId`,`objectId`);--> statement-breakpoint
CREATE INDEX `billing_payment_purchase_coverage` ON `billing_payment_fact` (`purchaseId`,`coverageKey`,`occurredAt`);--> statement-breakpoint
CREATE INDEX `billing_payment_recovery` ON `billing_payment_fact` (`processedAt`,`nextAttemptAt`);--> statement-breakpoint
CREATE INDEX `billing_payment_purchase_created` ON `billing_payment_fact` (`purchaseId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_payment_status_created` ON `billing_payment_fact` (`status`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_payment_provider_invoice` ON `billing_payment_fact` (`provider`,`accountId`,`providerMode`,json_extract("fact", '$.invoiceId'));--> statement-breakpoint
CREATE INDEX `billing_payment_provider_intent` ON `billing_payment_fact` (`provider`,`accountId`,`providerMode`,json_extract("fact", '$.paymentIntentId'));--> statement-breakpoint
CREATE INDEX `billing_payment_provider_charge` ON `billing_payment_fact` (`provider`,`accountId`,`providerMode`,json_extract("fact", '$.chargeId'));--> statement-breakpoint
CREATE UNIQUE INDEX `billing_purchase_scope_request` ON `billing_purchase` (`scopeKey`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_purchase_provider_session` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,`checkoutSessionId`);--> statement-breakpoint
CREATE INDEX `billing_purchase_provider_subscription` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,`subscriptionId`);--> statement-breakpoint
CREATE INDEX `billing_purchase_workspace_created` ON `billing_purchase` (`workspaceId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_purchase_created` ON `billing_purchase` (`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_purchase_product_created` ON `billing_purchase` (`productId`,`productRevision`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_purchase_provider_customer` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,`customerId`);--> statement-breakpoint
CREATE INDEX `billing_purchase_provider_item` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,`subscriptionItemId`);--> statement-breakpoint
CREATE INDEX `billing_purchase_provider_price` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,json_extract("bindingSnapshot", '$.priceId'));--> statement-breakpoint
CREATE INDEX `billing_purchase_provider_product` ON `billing_purchase` (`provider`,`accountId`,`providerMode`,json_extract("bindingSnapshot", '$.productId'));--> statement-breakpoint
CREATE UNIQUE INDEX `billing_receipt_scope_request` ON `billing_receipt` (`scopeKey`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_source_scope_key` ON `billing_source` (`scopeKey`,`sourceKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `billing_review_actor_request` ON `billing_review` (`actorId`,`requestKey`);--> statement-breakpoint
CREATE INDEX `billing_review_subject_created` ON `billing_review` (`subjectKind`,`subjectId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_review_scope_created` ON `billing_review` (`scopeKey`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `billing_review_created` ON `billing_review` (`createdAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_attachment_part_unique` ON `email_attachment` (`messageId`,`generation`,`partOrdinal`);--> statement-breakpoint
CREATE INDEX `email_attachment_generation_idx` ON `email_attachment` (`messageId`,`generation`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_attempt_number_unique` ON `email_attempt` (`messageId`,`attemptNo`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_attempt_claim_unique` ON `email_attempt` (`claimToken`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_attempt_provider_unique` ON `email_attempt` (`providerMessageId`);--> statement-breakpoint
CREATE INDEX `email_attempt_outcome_idx` ON `email_attempt` (`outcome`,`startedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_conversation_reply_token_unique` ON `email_conversation` (`replyToken`);--> statement-breakpoint
CREATE INDEX `email_conversation_mailbox_activity_idx` ON `email_conversation` (`mailboxKey`,`lastActivityAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_event_account_id_unique` ON `email_delivery_event` (`accountId`,`eventId`);--> statement-breakpoint
CREATE INDEX `email_event_provider_recipient_idx` ON `email_delivery_event` (`providerMessageId`,`recipient`,`providerTimestamp`);--> statement-breakpoint
CREATE INDEX `email_event_attempt_idx` ON `email_delivery_event` (`attemptId`,`providerTimestamp`);--> statement-breakpoint
CREATE INDEX `email_event_observed_idx` ON `email_delivery_event` (`observedAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_message_ingest_token_unique` ON `email_message` (`ingestToken`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_message_ingest_dedupe_unique` ON `email_message` (`ingestDedupeKey`);--> statement-breakpoint
CREATE INDEX `email_message_conversation_created_idx` ON `email_message` (`conversationId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_user_created_idx` ON `email_message` (`matchedUserId`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_source_idx` ON `email_message` (`sourceKind`,`sourceId`);--> statement-breakpoint
CREATE INDEX `email_message_activity_idx` ON `email_message` (`activityType`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_direction_created_idx` ON `email_message` (`direction`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_submission_created_idx` ON `email_message` (`submission`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_work_idx` ON `email_message` (`workKind`,`nextWorkAt`,`dispatchAfter`);--> statement-breakpoint
CREATE INDEX `email_message_expiry_idx` ON `email_message` (`bodyState`,`contentExpiresAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_message_rfc_id_idx` ON `email_message` (`rfcMessageId`);--> statement-breakpoint
CREATE UNIQUE INDEX `email_request_source_key_unique` ON `email_request` (`sourceKind`,`sourceId`,`requestKey`);--> statement-breakpoint
CREATE INDEX `email_request_accepted_idx` ON `email_request` (`acceptedAt`,`id`);--> statement-breakpoint
CREATE INDEX `email_request_message_idx` ON `email_request` (`messageId`);--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_contact_request_key_unique` ON `feedback_contact` (`requestKey`);--> statement-breakpoint
CREATE INDEX `feedback_contact_feedback_created_idx` ON `feedback_contact` (`feedbackId`,`createdAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_contact_channel_target_unique` ON `feedback_contact` (`channel`,`targetId`);--> statement-breakpoint
CREATE INDEX `feedback_contact_user_idx` ON `feedback_contact` (`recipientUserId`);--> statement-breakpoint
CREATE UNIQUE INDEX `feedback_submission_key_unique` ON `feedback_submission` (`submissionKey`);--> statement-breakpoint
CREATE INDEX `feedback_submission_created_idx` ON `feedback_submission` (`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `feedback_submission_state_created_idx` ON `feedback_submission` (`state`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `feedback_submission_source_created_idx` ON `feedback_submission` (`source`,`createdAt`,`id`);--> statement-breakpoint
CREATE INDEX `feedback_submission_user_idx` ON `feedback_submission` (`userId`);--> statement-breakpoint
CREATE INDEX `notification_receipt_user_read_idx` ON `notification_receipt` (`userId`,`readAt`,`notificationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `notification_source_request_unique` ON `notification` (`sourceNamespace`,`requestKey`);--> statement-breakpoint
CREATE INDEX `notification_published_id_idx` ON `notification` (`publishedAt`,`id`);--> statement-breakpoint
CREATE INDEX `notification_retention_idx` ON `notification` (`retainUntil`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `analytics_context_token_unique` ON `analytics_context` (`token`);--> statement-breakpoint
CREATE INDEX `analytics_context_expiry_idx` ON `analytics_context` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `analytics_context_purge_idx` ON `analytics_context` (`purgeAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `analytics_outbox_source_unique` ON `analytics_outbox` (`eventName`,`sourceKey`);--> statement-breakpoint
CREATE INDEX `analytics_outbox_due_idx` ON `analytics_outbox` (`nextAttemptAt`,`dispatchAfter`);--> statement-breakpoint
CREATE INDEX `analytics_outbox_claim_idx` ON `analytics_outbox` (`claimUntil`);--> statement-breakpoint
CREATE INDEX `analytics_outbox_diagnostic_idx` ON `analytics_outbox` (`diagnosticUntil`);--> statement-breakpoint
CREATE INDEX `analytics_outbox_purge_idx` ON `analytics_outbox` (`purgeAt`);--> statement-breakpoint
CREATE INDEX `analytics_outbox_context_idx` ON `analytics_outbox` (`contextId`);--> statement-breakpoint
CREATE UNIQUE INDEX `analytics_source_context_key_unique` ON `analytics_source_context` (`sourceKey`);--> statement-breakpoint
CREATE INDEX `analytics_source_context_expiry_idx` ON `analytics_source_context` (`expiresAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `commerce_payment_history_buyer` ON `commerce_payment_history` (`provider`,`accountId`,`providerMode`,`buyerId`);--> statement-breakpoint
CREATE UNIQUE INDEX `commerce_payment_snapshot_event` ON `commerce_payment_snapshot` (`provider`,`accountId`,`providerMode`,`paymentId`,`eventId`);--> statement-breakpoint
CREATE INDEX `commerce_payment_snapshot_payment` ON `commerce_payment_snapshot` (`paymentId`,`observedAt`);--> statement-breakpoint
CREATE INDEX `commerce_payment_snapshot_buyer` ON `commerce_payment_snapshot` (`buyerId`,`eventCreatedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_campaign_revision_identity` ON `promotion_campaign_revision` (`campaignId`,`revision`);--> statement-breakpoint
CREATE INDEX `promotion_campaign_created` ON `promotion_campaign` (`createdAt`,`campaignId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_checkout_admission_request` ON `promotion_checkout_admission` (`scopeKey`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_claim_request` ON `promotion_claim` (`actorUserId`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_claim_admission` ON `promotion_claim` (`admissionKey`);--> statement-breakpoint
CREATE INDEX `promotion_claim_campaign` ON `promotion_claim` (`campaignId`,`actorUserId`,`periodKey`);--> statement-breakpoint
CREATE INDEX `promotion_claim_actor_created` ON `promotion_claim` (`actorUserId`,`createdAt`,`claimId`);--> statement-breakpoint
CREATE INDEX `promotion_claim_code` ON `promotion_claim` (`codeId`,`actorUserId`);--> statement-breakpoint
CREATE INDEX `promotion_code_batch_created` ON `promotion_code_batch` (`createdAt`,`batchId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_code_batch_issuance` ON `promotion_code_batch` (`issuanceActorUserId`,`issuanceRequestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_code_value` ON `promotion_code` (`code`);--> statement-breakpoint
CREATE INDEX `promotion_code_batch_lookup` ON `promotion_code` (`batchId`,`codeId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_discount_resource_request` ON `promotion_discount_resource` (`accountId`,`mode`,`requestKey`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_discount_resource_provider` ON `promotion_discount_resource` (`accountId`,`mode`,`kind`,`providerObjectId`);--> statement-breakpoint
CREATE INDEX `promotion_discount_resource_status` ON `promotion_discount_resource` (`status`,`updatedAt`,`operationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_enrollment_user_rule` ON `promotion_enrollment` (`userId`,`campaignId`,`ruleKey`);--> statement-breakpoint
CREATE INDEX `promotion_enrollment_pending` ON `promotion_enrollment` (`claimId`,`createdAt`,`enrollmentId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_referral_code_user` ON `promotion_referral_code` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_referral_code_value` ON `promotion_referral_code` (`code`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_referral_payment_recovery_buyer` ON `promotion_referral_payment_recovery` (`buyerUserId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_referral_payment_scope_enrollment` ON `promotion_referral_payment_scope` (`enrollmentId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_referral_payment_identity` ON `promotion_referral_payment` (`identity`);--> statement-breakpoint
CREATE INDEX `promotion_referral_payment_enrollment` ON `promotion_referral_payment` (`enrollmentId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `promotion_referral_payment_recover_at` ON `promotion_referral_payment` (`recoverAt`,`id`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_registration_user` ON `promotion_registration` (`userId`);--> statement-breakpoint
CREATE INDEX `promotion_registration_pending` ON `promotion_registration` (`processedAt`,`verifiedAt`,`registrationId`);--> statement-breakpoint
CREATE INDEX `promotion_registration_referrer` ON `promotion_registration` (`referrerUserId`,`registeredAt`,`registrationId`);--> statement-breakpoint
CREATE UNIQUE INDEX `promotion_reward_claim_occurrence` ON `promotion_reward` (`claimId`,`occurrence`);--> statement-breakpoint
CREATE INDEX `promotion_reward_pending` ON `promotion_reward` (`status`,`nextAttemptAt`,`rewardId`);--> statement-breakpoint
CREATE INDEX `promotion_reward_target_created` ON `promotion_reward` (`targetUserId`,`createdAt`,`rewardId`);