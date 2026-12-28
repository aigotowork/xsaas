/** @aiPurpose Trusted immutable package delivery, source closure and source reversal capabilities. */
export { grantFromSource, previewGrantFromSource, holdFromSource, revokeFromSource, grantPackage, previewGrant, retryFulfillment, revokeGrant, getFulfillment, listFulfillments, ensureDueGrants } from "./service";
export { reverseFromSource } from "./reversal";
export { isPromotionRecipientReady } from "./eligibility";
export type { PromotionGrantSource, GrantFromSourceInput, GrantPackageInput, GrantPreview, GrantResult, RevokeFromSourceInput, RevokeFromSourceResult,
  Fulfillment, GrantEffect, FulfillmentPage, RevokeResult, RetryFulfillmentInput, RevokeGrantInput } from "./contracts";
export type { ReverseFromSourceInput, ReverseFromSourceResult } from "./reversal-contracts";
