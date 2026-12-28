/** @aiPurpose Specify notification storage intent, atomic publication and bounded read guarantees. */
import type { AdminNotification, NotificationCategory, NotificationCleanupResult, NotificationCommand, NotificationContent, NotificationReadResult, NotificationRecipients, Publication, NotificationErrorCode } from "@xsaas/saas-server/modules/notifications/model/index.ts";

/** @aiPurpose Distinguish a committed attempt from a definite rejection. @aiUsage A thrown I/O failure may follow a commit; recover by the original key before reporting failure. */
export type NotificationPublishResult = { status: "committed" } | { status: "rejected"; code: Extract<NotificationErrorCode, "notification_snapshot_capacity_exceeded" | "notification_team_unavailable" | "notification_recipient_unavailable" | "notification_request_expired"> };

/** @aiPurpose Preserve trusted source facts alongside the canonical command. @aiUsage Admin and feedback adapters own their fixed namespaces and source identities. */
export interface NotificationPublicationRequest {
  command: NotificationCommand;
  sourceNamespace: "admin" | "feedback-contact";
  actorUserId: string | null;
  feedbackId: string | null;
  contactId: string | null;
}

/** @aiPurpose Represent a validated descending publication boundary. @aiUsage Services validate identity and filter binding before storage receives this value. */
export interface NotificationPageBoundary {
  at: number;
  id: string;
}

/** @aiPurpose Describe one visible immutable receipt before locale selection. @aiUsage Storage filters ownership, completion and expiry before returning entries. */
export interface NotificationInboxEntry extends Publication {
  category: NotificationCategory;
  content: NotificationContent;
  readAt: string | null;
}

/** @aiPurpose Isolate notification policy from persistence mechanisms. @aiUsage publishAtomically fixes recipients and rechecks eligibility, capacity, actor and time in the same commit. */
export interface NotificationRepo {
  findByRequest(input: { sourceNamespace: NotificationPublicationRequest["sourceNamespace"]; requestKey: string }): Promise<AdminNotification | null>;
  publishAtomically(input: { request: NotificationPublicationRequest; now: Date; expiresAt: Date }): Promise<NotificationPublishResult>;
  countRecipients(input: { recipients: NotificationRecipients; now: Date }): Promise<number>;
  listPublications(input: { limit: number; boundary: NotificationPageBoundary | null }): Promise<AdminNotification[]>;
  inspectPublication(input: { notificationId: string }): Promise<AdminNotification | null>;
  listInbox(input: { userId: string; now: Date; limit: number; boundary: NotificationPageBoundary | null; unreadOnly: boolean }): Promise<NotificationInboxEntry[]>;
  countUnread(input: { userId: string; now: Date }): Promise<number>;
  markRead(input: { userId: string; notificationId: string; now: Date }): Promise<NotificationReadResult | null>;
  cleanupExpired(input: { now: Date }): Promise<NotificationCleanupResult>;
}
