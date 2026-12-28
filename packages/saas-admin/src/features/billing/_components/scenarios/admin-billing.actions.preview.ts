/** @aiPurpose Replace generated staff Actions only in the Storybook host; retain native input/output types and safe-action hooks. */
import { fn } from "storybook/test";
import type * as NativeActions from "@xsaas/app/generated/browser/admin-billing.ts";

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const previewBillingGrantAction = fn<typeof NativeActions.previewBillingGrantAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: previewBillingGrantAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const executeBillingGrantAction = fn<typeof NativeActions.executeBillingGrantAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: executeBillingGrantAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const adjustBillingCreditsAction = fn<typeof NativeActions.adjustBillingCreditsAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: adjustBillingCreditsAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const revokeBillingGrantAction = fn<typeof NativeActions.revokeBillingGrantAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: revokeBillingGrantAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const retryCommerceFulfillmentAction = fn<typeof NativeActions.retryCommerceFulfillmentAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: retryCommerceFulfillmentAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const readCheckoutRecoveryAction = fn<typeof NativeActions.readCheckoutRecoveryAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: readCheckoutRecoveryAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const inspectCheckoutRecoveryAction = fn<typeof NativeActions.inspectCheckoutRecoveryAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: inspectCheckoutRecoveryAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const recoverCheckoutLinkAction = fn<typeof NativeActions.recoverCheckoutLinkAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: recoverCheckoutLinkAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const recordBillingReviewAction = fn<typeof NativeActions.recordBillingReviewAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: recordBillingReviewAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const startBillingDraftAction = fn<typeof NativeActions.startBillingDraftAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: startBillingDraftAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const cloneBillingDraftAction = fn<typeof NativeActions.cloneBillingDraftAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: cloneBillingDraftAction");
});

/** @aiPurpose Control this native Action in a preview. @aiUsage Configure an explicit result in the owning story before interaction. */
export const exportBillingDraftAction = fn<typeof NativeActions.exportBillingDraftAction>().mockImplementation(async () => {
  throw new Error("Unconfigured preview Action: exportBillingDraftAction");
});

