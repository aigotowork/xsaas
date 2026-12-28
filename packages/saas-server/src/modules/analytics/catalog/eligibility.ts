/** @aiPurpose Select consented event eligibility and bounded browser-session attribution. */
import { ANALYTICS_LIMITS, type AnalyticsBrowserContext, type AnalyticsEligibility, type AnalyticsEligibilityInput, type AnalyticsSourceSurface } from "../contracts";

export function selectAnalyticsEligibility(input: AnalyticsEligibilityInput): AnalyticsEligibility {
  if (!input.enabled) {
    return { eligible: false, reason: "disabled" };
  }
  if (input.consent !== "granted") {
    return { eligible: false, reason: "consent_required" };
  }
  if (input.sourceSurface !== "web" && input.sourceSurface !== "provider") {
    return { eligible: false, reason: "unsupported_surface" };
  }
  if (!Number.isSafeInteger(input.now) || !Number.isSafeInteger(input.occurredAt) || input.occurredAt < 0 || input.occurredAt > input.now) {
    return { eligible: false, reason: "invalid_time" };
  }
  if (input.now - input.occurredAt > ANALYTICS_LIMITS.eventAgeMs) {
    return { eligible: false, reason: "expired_event" };
  }
  const context = input.context;
  if (!context) {
    return { eligible: false, reason: "no_browser_context" };
  }
  if (!isValidContextIdentity(context) || !isValidContextTime({ context, occurredAt: input.occurredAt })) {
    return { eligible: false, reason: "invalid_browser_context" };
  }
  if (input.now >= context.expiresAt) {
    return { eligible: false, reason: "expired_context" };
  }
  if (context.consentRevision !== input.currentConsentRevision) {
    return { eligible: false, reason: "consent_changed" };
  }
  return { eligible: true };
}

function isValidContextIdentity(context: AnalyticsBrowserContext): boolean {
  return typeof context.clientId === "string" && context.clientId.length <= ANALYTICS_LIMITS.clientId && /^[A-Za-z0-9._-]+$/.test(context.clientId)
    && (context.sessionId === undefined || (typeof context.sessionId === "string" && /^[0-9]{1,20}$/.test(context.sessionId)))
    && typeof context.consentRevision === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(context.consentRevision);
}

function isValidContextTime({ context, occurredAt }: { context: AnalyticsBrowserContext; occurredAt: number }): boolean {
  return Number.isSafeInteger(context.capturedAt) && Number.isSafeInteger(context.expiresAt)
    && context.capturedAt >= 0 && context.expiresAt > context.capturedAt && context.expiresAt - context.capturedAt <= ANALYTICS_LIMITS.contextAgeMs
    && occurredAt >= context.capturedAt && occurredAt < context.expiresAt;
}

/** After eligibility, use this conservative application budget; context validity is not session freshness. */
export function selectAnalyticsSessionId({ context, occurredAt, sourceSurface, now }: { context: AnalyticsBrowserContext; occurredAt: number; sourceSurface: AnalyticsSourceSurface; now: number }): string | undefined {
  if (sourceSurface !== "web" || typeof context.sessionId !== "string" || !/^[0-9]{1,20}$/.test(context.sessionId)
    || !Number.isSafeInteger(context.capturedAt) || !Number.isSafeInteger(occurredAt) || !Number.isSafeInteger(now)
    || occurredAt < context.capturedAt || occurredAt > now || now - context.capturedAt > ANALYTICS_LIMITS.sessionAssociationAgeMs) {
    return undefined;
  }
  return context.sessionId;
}
