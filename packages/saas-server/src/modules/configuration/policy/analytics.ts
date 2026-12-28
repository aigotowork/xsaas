/** @aiPurpose Share browser-safe validators for distinct GA stream and report identities. */
const MEASUREMENT_ID_PATTERN = /^G-[A-Z0-9]{4,32}$/;
const PROPERTY_ID_PATTERN = /^[0-9]{1,20}$/;

export function isAnalyticsMeasurementId(value: unknown): value is string {
  return typeof value === "string" && MEASUREMENT_ID_PATTERN.test(value);
}

/** @aiPurpose Validate a report Property identity. @aiUsage Pass a raw ID; whitespace and Measurement IDs are rejected. */
export function isAnalyticsPropertyId(value: unknown): value is string {
  return typeof value === "string" && value === value.trim() && PROPERTY_ID_PATTERN.test(value);
}
