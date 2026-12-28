import type { FieldDescription, TableMetadata } from "./types";

const timestamps = {
  createdAt: { message: "createdAt", format: "unixMilliseconds" },
  updatedAt: { message: "updatedAt", format: "unixMilliseconds" },
} as const satisfies Record<string, FieldDescription>;

export const communicationsDictionary = {
  emailConversationTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/inbound/parse.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", mailboxKey: "mailboxKey", replyToken: "replyToken",
      externalAddress: "externalAddress", subject: "emailSubject",
      lastActivityAt: { message: "emailLastActivity", format: "unixMilliseconds" },
    },
  },
  emailMessageTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/inbound/parse.ts; packages/saas-server/src/modules/email/repository/client.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", mailboxKey: "mailboxKey", direction: "emailDirection", purpose: "emailPurpose",
      activityType: "emailActivityType", conversationId: "conversationId", ingestToken: "ingestToken",
      ingestDedupeKey: "ingestDedupeKey", rawFingerprint: "rawFingerprint", envelopeFrom: "envelopeFrom",
      envelopeTo: "envelopeTo", headerFrom: "headerFrom", replyAddress: "replyAddress", recipientAddress: "recipientAddress",
      maskedRecipient: "maskedRecipient", matchedUserId: "matchedUserId", sourceKind: "emailSourceKind", sourceId: "emailSourceId",
      requestKey: "emailRequestKey", subject: "emailSubject", rfcMessageId: "rfcMessageId", inReplyTo: "inReplyTo",
      references: { message: "emailReferences", format: "json" }, rawKey: "emailRawKey", preparedKey: "emailPreparedKey",
      bodyKey: "emailBodyKey", bodyState: "emailBodyState", bodyGeneration: "emailBodyGeneration",
      parseLeaseUntil: { message: "parseLeaseUntil", format: "unixMilliseconds" }, parseAttempts: "parseAttempts",
      parseFailureCode: "parseFailureCode", submission: "emailSubmission", delivery: "emailDelivery", providerMessageId: "emailProviderMessageId",
      failureCode: "emailFailureCode", sendGeneration: "sendGeneration", activeAttemptToken: "activeAttemptToken",
      workKind: "emailWorkKind", nextWorkAt: { message: "emailNextWorkAt", format: "unixMilliseconds" },
      dispatchAfter: { message: "emailDispatchAfter", format: "unixMilliseconds" }, dispatchCount: "emailDispatchCount",
      receivedAt: { message: "emailReceivedAt", format: "unixMilliseconds" }, acceptedAt: { message: "emailAcceptedAt", format: "unixMilliseconds" },
      contentExpiresAt: { message: "emailContentExpiresAt", format: "unixMilliseconds" },
      purgingAt: { message: "emailPurgingAt", format: "unixMilliseconds" }, complainedAt: { message: "emailComplainedAt", format: "unixMilliseconds" },
      purgeKeys: { message: "emailPurgeKeys", format: "json" },
    },
  },
  emailRequestTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/outbound/service.ts; packages/saas-server/src/modules/email/repository/client.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", sourceKind: "emailSourceKind", sourceId: "emailSourceId", requestKey: "emailRequestKey",
      requestedAt: { message: "emailRequestedAt", format: "iso" }, commandKind: "emailCommandKind", messageId: "emailRequestMessage",
      originalMessageId: { message: "originalMessageId", references: "email_message.id" },
      originalConversationId: { message: "originalConversationId", references: "email_conversation.id" }, preparedKey: "emailPreparedKey",
      acceptedAt: { message: "emailAcceptedAt", format: "unixMilliseconds" }, retiredAt: { message: "emailRetiredAt", format: "unixMilliseconds" },
    },
  },
  emailAttachmentTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/inbound/parse.ts; packages/saas-server/src/modules/email/reading/service.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", messageId: "emailMessageId", generation: "attachmentGeneration", partOrdinal: "partOrdinal",
      filename: "attachmentFilename", contentType: "attachmentContentType", bytes: { message: "attachmentBytes", format: "bytes" },
      disposition: "attachmentDisposition", contentId: "attachmentContentId", bucketKey: "attachmentBucketKey",
    },
  },
  emailAttemptTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/repository/client.ts; packages/saas-server/src/modules/email/outbound/send.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", messageId: "emailMessageId", attemptNo: "emailAttemptNo", claimToken: "emailClaimToken",
      startedAt: { message: "emailAttemptStarted", format: "unixMilliseconds" }, finishedAt: { message: "emailAttemptFinished", format: "unixMilliseconds" },
      outcome: "emailAttemptOutcome", providerMessageId: "emailProviderMessageId", errorCode: "emailAttemptError",
      retryAfter: { message: "emailRetryAfter", format: "unixMilliseconds" },
    },
  },
  emailDeliveryEventTable: {
    source: "packages/saas-server/src/modules/email/storage/email-schema.ts; packages/saas-server/src/modules/email/outbound/events.ts; packages/saas-server/src/modules/email/maintenance.ts",
    columns: {
      ...timestamps, id: "id", accountId: "emailEventAccount", eventId: "emailEventId", providerMessageId: "emailProviderMessageId",
      recipient: "emailEventRecipient", type: "emailEventType", providerTimestamp: { message: "emailProviderTimestamp", format: "unixMilliseconds" },
      terminal: { message: "emailEventTerminal", format: "boolean" }, reasonCode: "emailEventReason", attemptId: "emailEventAttempt",
      observedAt: { message: "emailEventObserved", format: "unixMilliseconds" },
    },
  },
  feedbackSubmissionTable: {
    source: "packages/saas-server/src/modules/feedback/storage/feedback-schema.ts; packages/saas-server/src/modules/feedback/submission.ts; packages/saas-server/src/modules/feedback/admin.ts",
    columns: {
      ...timestamps, id: "id", submissionKey: "feedbackSubmissionKey", message: "feedbackMessage", contactEmail: "feedbackEmail",
      userId: "feedbackUser", sourcePath: "feedbackSourcePath", source: "feedbackSource", locale: "feedbackLocale", state: "feedbackState",
      revision: "feedbackRevision", handledAt: { message: "feedbackHandledAt", format: "unixMilliseconds" },
      handledByUserId: { message: "feedbackHandledBy", references: "user.id" },
    },
  },
  feedbackContactTable: {
    source: "packages/saas-server/src/modules/feedback/storage/feedback-schema.ts; docs/communications/feedback.md",
    columns: {
      ...timestamps, id: "id", requestKey: "feedbackContactRequest", feedbackId: "feedbackId",
      actorUserId: { message: "feedbackContactActor", references: "user.id" }, channel: "feedbackContactChannel",
      recipientEmail: "feedbackRecipientEmail", recipientUserId: "feedbackRecipientUser", acceptanceState: "feedbackAcceptanceState",
      targetId: "feedbackContactTarget", lastErrorCode: "feedbackContactError",
    },
  },
  notificationTable: {
    source: "packages/saas-server/src/modules/notifications/storage/notification-schema.ts; packages/saas-server/src/modules/notifications/repository/client.ts",
    columns: {
      id: "id", createdAt: timestamps.createdAt, sourceNamespace: "notificationNamespace", requestKey: "notificationRequestKey",
      requestedAt: { message: "notificationRequestedAt", format: "unixMilliseconds" }, recipients: { message: "notificationRecipients", format: "json" },
      category: "notificationCategory", content: { message: "notificationContent", format: "json" },
      explicitExpiresAt: { message: "notificationExplicitExpiry", format: "unixMilliseconds" },
      expiresAt: { message: "notificationExpiry", format: "unixMilliseconds" }, publishedAt: { message: "notificationPublishedAt", format: "unixMilliseconds" },
      recipientCount: "notificationRecipientCount", actorUserId: "notificationActor",
      feedbackId: { message: "notificationFeedback", references: "feedback_submission.id" },
      contactId: { message: "notificationContact", references: "feedback_contact.id" },
      retainUntil: { message: "notificationRetention", format: "unixMilliseconds" },
    },
  },
  notificationReceiptTable: {
    source: "packages/saas-server/src/modules/notifications/storage/notification-schema.ts; packages/saas-server/src/modules/notifications/inbox.ts; packages/saas-server/src/modules/notifications/repository/client.ts",
    columns: {
      notificationId: "notificationId", userId: "notificationUser", createdAt: timestamps.createdAt,
      readAt: { message: "notificationReadAt", format: "unixMilliseconds" },
    },
  },
} satisfies Record<string, TableMetadata>;
