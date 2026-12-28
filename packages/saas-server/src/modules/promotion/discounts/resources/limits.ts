/** @aiPurpose Shared representation ceilings for resource policy and admin request schemas. */

/** @aiPurpose Keep resource boundary limits consistent across service and surfaces. @aiUsage Reuse these ceilings; cross-field business validation remains in policy.ts. */
export const DISCOUNT_RESOURCE_LIMITS = {
  products: 100,
  identifierLength: 255,
  codeLength: 100,
  requestKeyLength: 200,
  revisionIdLength: 200,
  contextProducts: 100,
  couponPage: 100,
  defaultPageSize: 25,
} as const;
