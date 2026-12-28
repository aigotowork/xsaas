/** @aiPurpose Own notification publication and retention limits shared by policy and atomic storage. */
export const NOTIFICATION_RECIPIENT_LIMIT = 1_000;
export const NOTIFICATION_REQUEST_WINDOW_MS = 24 * 60 * 60 * 1_000;
export const NOTIFICATION_MAX_LIFETIME_MS = 180 * 24 * 60 * 60 * 1_000;
export const NOTIFICATION_MIN_RETENTION_MS = 30 * 24 * 60 * 60 * 1_000;
