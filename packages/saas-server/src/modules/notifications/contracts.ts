/** @aiPurpose Define notification capabilities and explicit repository, identity and clock dependencies. */
import type { NotificationRepo } from "@xsaas/saas-server/modules/notifications/repository/index.ts";
import type { NotificationCommand, Publication, UserNotificationCommand, NotificationPageInput, AdminNotification, NotificationRequestInput, NotificationIdInput, NotificationRecipientPreviewInput, NotificationRecipientPreview, MyNotificationPageInput, MyNotificationPage, AdminNotificationPage, NotificationReadResult, NotificationCleanupResult } from "./model/index";

/** @aiPurpose Bind trusted feedback contact events to the fixed feedback-contact namespace. @aiUsage Persist contact first; preserve contactId/requestedAt on every lookup or retry. */
export interface NotificationPublisher {
  publishUserNotification(input: UserNotificationCommand): Promise<Publication>;
  getNotificationByRequest(input: NotificationRequestInput): Promise<Publication | null>;
}

/** @aiPurpose Publish and inspect notifications as a live administrator. @aiUsage Each operation verifies the current identity and its required scope. */
export interface NotificationAdministration {
  send(input: NotificationCommand): Promise<Publication>;
  previewRecipients(input: NotificationRecipientPreviewInput): Promise<NotificationRecipientPreview>;
  findByRequest(input: NotificationRequestInput): Promise<Publication | null>;
  list(input?: NotificationPageInput): Promise<AdminNotificationPage>;
  inspect(input: NotificationIdInput): Promise<AdminNotification>;
}

/** @aiPurpose Read and acknowledge the current personal inbox. @aiUsage Identity comes from the injected access capability, never from input. */
export interface NotificationInbox {
  list(input: MyNotificationPageInput): Promise<MyNotificationPage>;
  countUnread(): Promise<number>;
  markRead(input: NotificationIdInput): Promise<NotificationReadResult>;
}

/** @aiPurpose Sweep expired retained records in bounded passes. @aiUsage Supply only to trusted scheduler or maintenance code. */
export interface NotificationMaintenance {
  cleanupExpired(): Promise<NotificationCleanupResult>;
}

/** @aiPurpose Group notification capabilities at the application composition boundary. @aiUsage Inject only the required capability into each consumer. */
export interface NotificationService {
  admin: NotificationAdministration;
  inbox: NotificationInbox;
  publisher: NotificationPublisher;
  maintenance: NotificationMaintenance;
}

/** @aiPurpose Resolve current identities and authorization for every operation. @aiUsage Adapters preserve cookie/bearer scope, audience and live-account semantics. */
export interface NotificationAccess {
  requireAdmin(scope: "admin:read" | "admin:write"): Promise<string>;
  requirePersonalUser(): Promise<string>;
}

/** @aiPurpose Supply request/task-local collaborators without selecting infrastructure. @aiUsage Construction performs no I/O; time comes from a trusted clock. */
export interface NotificationServiceDependencies {
  repo: NotificationRepo;
  access: NotificationAccess;
  now(): Date;
}
