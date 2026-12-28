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
CREATE TABLE `example_note` (
	`id` text PRIMARY KEY,
	`workspaceId` text NOT NULL,
	`title` text(160) NOT NULL,
	`body` text(8000) NOT NULL,
	`revision` integer NOT NULL,
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	CONSTRAINT `fk_example_note_workspaceId_team_id_fk` FOREIGN KEY (`workspaceId`) REFERENCES `team`(`id`)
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
CREATE TABLE `team_invitation` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`email` text(255) NOT NULL,
	`roleId` text NOT NULL,
	`isSystemRole` integer NOT NULL,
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
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`userId` text NOT NULL,
	`roleId` text NOT NULL,
	`isSystemRole` integer NOT NULL,
	`invitedBy` text,
	`invitedAt` integer,
	`joinedAt` integer,
	`expiresAt` integer,
	`isActive` integer NOT NULL,
	CONSTRAINT `fk_team_membership_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`),
	CONSTRAINT `fk_team_membership_userId_user_id_fk` FOREIGN KEY (`userId`) REFERENCES `user`(`id`),
	CONSTRAINT `fk_team_membership_invitedBy_user_id_fk` FOREIGN KEY (`invitedBy`) REFERENCES `user`(`id`)
);
--> statement-breakpoint
CREATE TABLE `team_role` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`teamId` text NOT NULL,
	`name` text(255) NOT NULL,
	`description` text(1000),
	`permissions` text NOT NULL,
	`metadata` text(5000),
	`isEditable` integer NOT NULL,
	CONSTRAINT `fk_team_role_teamId_team_id_fk` FOREIGN KEY (`teamId`) REFERENCES `team`(`id`)
);
--> statement-breakpoint
CREATE TABLE `team` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
	`id` text PRIMARY KEY,
	`name` text(255) NOT NULL,
	`slug` text(255) NOT NULL,
	`personalOwnerId` text(255),
	`description` text(1000),
	`avatarUrl` text(600),
	`settings` text(10000),
	`billingEmail` text(255),
	`subscriptionPlanId` text(100),
	`planExpiresAt` integer,
	`stripeCustomerId` text(255),
	`stripeSubscriptionId` text(255),
	`subscriptionStatus` text(50),
	`subscriptionInterval` text(10),
	`subscriptionAddonIds` text,
	`cancelAtPeriodEnd` integer NOT NULL,
	`trialUsedAt` integer
);
--> statement-breakpoint
CREATE TABLE `user` (
	`createdAt` integer NOT NULL,
	`updatedAt` integer NOT NULL,
	`updateCounter` integer,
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
CREATE INDEX `auth_account_user_idx` ON `auth_account` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `auth_account_identity_unique` ON `auth_account` (`providerId`,`accountId`);--> statement-breakpoint
CREATE UNIQUE INDEX `auth_session_token_unique` ON `auth_session` (`token`);--> statement-breakpoint
CREATE INDEX `auth_session_user_idx` ON `auth_session` (`userId`);--> statement-breakpoint
CREATE INDEX `auth_session_expires_idx` ON `auth_session` (`expiresAt`);--> statement-breakpoint
CREATE INDEX `auth_verification_identifier_idx` ON `auth_verification` (`identifier`);--> statement-breakpoint
CREATE INDEX `auth_verification_expires_idx` ON `auth_verification` (`expiresAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `banned_email_kind_value_unique` ON `banned_email` (`kind`,`value`);--> statement-breakpoint
CREATE INDEX `banned_email_created_at_idx` ON `banned_email` (`createdAt`);--> statement-breakpoint
CREATE INDEX `example_note_workspace_updated_idx` ON `example_note` (`workspaceId`,`updatedAt`);--> statement-breakpoint
CREATE INDEX `passkey_user_id_idx` ON `passkey_credential` (`userId`);--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credential_id_unique` ON `passkey_credential` (`credentialID`);--> statement-breakpoint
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
CREATE INDEX `role_idx` ON `user` (`role`);--> statement-breakpoint
CREATE INDEX `user_created_at_idx` ON `user` (`createdAt`);--> statement-breakpoint
CREATE INDEX `user_banned_at_idx` ON `user` (`bannedAt`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);--> statement-breakpoint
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
CREATE INDEX `email_request_message_idx` ON `email_request` (`messageId`);