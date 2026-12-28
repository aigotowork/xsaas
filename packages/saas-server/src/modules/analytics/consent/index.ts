/** @aiPurpose Expose browser consent choices, subscription and safe snapshots. */
export { ANALYTICS_CONSENT_STORAGE_KEY, UNKNOWN_ANALYTICS_CONSENT } from "./state";
export type { AnalyticsConsentSnapshot } from "./state";
export { getAnalyticsConsentSnapshot, subscribeAnalyticsConsent, grantAnalyticsConsent, denyAnalyticsConsent, withdrawAnalyticsConsent } from "./store";
