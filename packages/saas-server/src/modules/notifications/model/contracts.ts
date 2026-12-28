/** @aiPurpose Own notification values once, deriving validated data shapes from their shared schemas. */
import type { z } from "@xsaas/saas-server/contracts/validation.ts";
import type { notificationCommandSchema, notificationPageSchema, myNotificationsSchema, notificationIdSchema, notificationRequestKeySchema, notificationPublicationSchema, adminNotificationResponseSchema, adminNotificationListResponseSchema, adminNotificationPreviewResponseSchema } from "@xsaas/saas-server/modules/communications/schemas/notification.schema.ts";

/** @aiPurpose Publish an immutable recipient/content snapshot. @aiUsage Keep the request key and original UTC time stable on retry. @see {@link NotificationErrorCode} for ActionError.code failures. */
export type NotificationCommand = z.output<typeof notificationCommandSchema>;
export type NotificationCategory = NotificationCommand["category"];
export type NotificationRecipients = NotificationCommand["recipients"];
/** @aiPurpose Store historical plain text in known locales. @aiUsage Supply sourceLocale and at least its variant; feedback forbids target. */
export type NotificationContent = NotificationCommand["content"];
/** @aiPurpose Describe a committed complete publication. @aiUsage Success fixes the recipient set; read state is independent. */
export type Publication = z.output<typeof notificationPublicationSchema>;
export type AdminNotification = z.output<typeof adminNotificationResponseSchema>;
export type AdminNotificationPage = z.output<typeof adminNotificationListResponseSchema>;
export type NotificationRecipientPreview = z.output<typeof adminNotificationPreviewResponseSchema>;
export type NotificationPageInput = z.input<typeof notificationPageSchema>;
export type MyNotificationPageInput = z.input<typeof myNotificationsSchema>;
export type NotificationIdInput = z.output<typeof notificationIdSchema>;
export type NotificationRequestInput = z.output<typeof notificationRequestKeySchema>;

/** @aiPurpose Bind trusted contact facts to one original command. @aiUsage Preserve the contact ID/time on every retry; targets are forbidden. */
export interface UserNotificationCommand extends Omit<NotificationCommand, "recipients" | "category" | "content"> {
  userId: string;
  category: "account";
  content: Omit<NotificationContent, "target">;
  feedbackContext: { feedbackId: string; contactId: string };
}
export interface NotificationRecipientPreviewInput { recipients: NotificationRecipients; }
export interface MyNotification {
  notificationId: string;
  category: NotificationCategory;
  title: string;
  body: string;
  target: string | null;
  publishedAt: string;
  expiresAt: string;
  readAt: string | null;
}
export interface MyNotificationPage { items: MyNotification[]; nextCursor: string | null; }
export interface NotificationReadResult { readAt: string; }
export interface NotificationCleanupResult { receiptsDeleted: number; notificationsDeleted: number; }

/** @aiPurpose Stable notification failures shared by domain behavior and storage outcomes. @aiUsage Authorization also uses NOT_AUTHORIZED/FORBIDDEN; uncertain writes retain their original request key. */
export type NotificationErrorCode =
  | "notification_invalid_input" | "notification_target_not_allowed"
  | "notification_recipient_unavailable" | "notification_team_unavailable"
  | "notification_idempotency_conflict" | "notification_request_expired"
  | "notification_snapshot_capacity_exceeded" | "notification_not_found"
  | "notification_temporarily_unavailable";
