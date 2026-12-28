/** @aiPurpose Expose notification persistence through its native contract and injected D1 client factory. */
export { createNotificationRepo } from "./client";
export type { NotificationRepo, NotificationPublicationRequest, NotificationPageBoundary, NotificationInboxEntry, NotificationPublishResult } from "./contracts";
