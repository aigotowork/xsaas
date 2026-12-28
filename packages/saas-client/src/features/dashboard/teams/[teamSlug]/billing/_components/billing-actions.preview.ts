/** @aiPurpose Replace generated Billing Actions at the Storybook host boundary without loading server providers. */
import { fn } from "storybook/test";
import type * as NativeActions from "@xsaas/app/generated/browser/billing.ts";

const unconfigured = { serverError: { code: "PREVIEW_UNCONFIGURED", message: "Configure this Action result in the story before invoking it." } };

export const createSubscriptionAction = fn<typeof NativeActions.createSubscriptionAction>(async () => unconfigured);
export const startTrialSetupAction = fn<typeof NativeActions.startTrialSetupAction>(async () => unconfigured);
export const completeTrialAction = fn<typeof NativeActions.completeTrialAction>(async () => unconfigured);
export const changePlanAction = fn<typeof NativeActions.changePlanAction>(async () => unconfigured);
export const cancelSubscriptionAction = fn<typeof NativeActions.cancelSubscriptionAction>(async () => unconfigured);
export const resumePaymentAction = fn<typeof NativeActions.resumePaymentAction>(async () => unconfigured);
export const getTeamBillingAction = fn<typeof NativeActions.getTeamBillingAction>(async () => unconfigured);
export const updateAddonQuantityAction = fn<typeof NativeActions.updateAddonQuantityAction>(async () => unconfigured);
export const createBillingPortalSessionAction = fn<typeof NativeActions.createBillingPortalSessionAction>(async () => unconfigured);
export const startBillingCheckoutAction = fn<typeof NativeActions.startBillingCheckoutAction>(async () => unconfigured);
