/** @aiPurpose Keeps the email domain's resource and recovery bounds in one place. */
export const EMAIL_MAILBOX_KEY = "support";
export const EMAIL_R2_PREFIX = "mail/";
export const EMAIL_RAW_MAX_BYTES = 25 * 1024 * 1024;
export const EMAIL_TEXT_MAX_LENGTH = 100_000;
export const EMAIL_BODY_MAX_BYTES = 512 * 1024;
export const EMAIL_SUBJECT_MAX_LENGTH = 255;
export const EMAIL_MAX_ATTACHMENTS = 100;
export const EMAIL_MAX_MIME_DEPTH = 30;
export const EMAIL_PAGE_MAX_SIZE = 50;
export const EMAIL_REQUEST_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;
export const EMAIL_REQUEST_FUTURE_TOLERANCE_MS = 5 * 60 * 1000;
export const EMAIL_MAX_ATTEMPTS = 5;
export const EMAIL_WORK_DELAY_MS = 5 * 60 * 1000;
export const EMAIL_PARSE_LEASE_MS = 10 * 60 * 1000;
export const EMAIL_UNKNOWN_AFTER_MS = 10 * 60 * 1000;
export const EMAIL_CONTENT_RETENTION_MS = 180 * 24 * 60 * 60 * 1000;
export const EMAIL_METADATA_RETENTION_MS = 400 * 24 * 60 * 60 * 1000;
export const EMAIL_ORPHAN_MIN_AGE_MS = 48 * 60 * 60 * 1000;
export const EMAIL_MAINTENANCE_PAGE_SIZE = 100;
export const EMAIL_R2_SWEEP_PAGES = 10;
export const EMAIL_R2_SWEEP_DELETE_LIMIT = 500;
export const EMAIL_RETENTION_CURSOR_KEY = "mail:retention:cursor";
export const EMAIL_RETENTION_CURSOR_TTL_SECONDS = 7 * 24 * 60 * 60;
export const EMAIL_PROVIDER_CONSOLE_URL = "https://dash.cloudflare.com/?to=/:account/email-service";

export const EMAIL_PROTECTED_SUPPORT_SUBMISSIONS = ["sending", "unknown"] as const;
export const EMAIL_ACTIVITY_WINDOW_MS = 90 * 24 * 60 * 60 * 1000;
