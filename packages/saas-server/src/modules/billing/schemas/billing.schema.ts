import { z } from "@xsaas/saas-server/contracts/validation.ts";
import { idField, teamIdField } from "@xsaas/saas-server/contracts/schemas/fields.ts";
import { AVAILABLE_BILLING_INTERVALS, PAID_PLAN_IDS, type TeamPlanId } from "@xsaas/app/config/constants/plans.ts";
import { ADDON_MAX_QUANTITY } from "@xsaas/app/config/constants/addons.ts";
import { checkoutDiscountSelectionSchema } from "./checkout-discount.schema.ts";

// Only paid plans can be subscribed to / switched to; the free plan is the implicit
// "no active subscription" state handled by cancellation. Typed as a non-empty
// TeamPlanId tuple so parsed planId needs no downstream casts.
const paidPlanIds = PAID_PLAN_IDS as [TeamPlanId, ...TeamPlanId[]];

// Derived from the catalog: "year" only validates when yearly billing is enabled.
const billingInterval = z.enum(AVAILABLE_BILLING_INTERVALS).prefault("month");

export const createSubscriptionSchema = z.object({
  teamId: teamIdField(),
  planId: z.enum(paidPlanIds),
  interval: billingInterval,
});

export const paidSubscriptionCheckoutSchema = createSubscriptionSchema.extend({
  requestKey: idField(),
  discount: checkoutDiscountSelectionSchema.optional(),
});

export const changePlanSchema = z.object({
  teamId: teamIdField(),
  planId: z.enum(paidPlanIds),
  interval: billingInterval,
});

// Completes the card-first trial flow: the client passes back the SetupIntent it confirmed.
// The plan and interval come from the SetupIntent metadata, never from the client.
export const completeTrialSchema = z.object({
  teamId: teamIdField(),
  setupIntentId: idField(),
});

// What startTrialSetupAction stamps on the SetupIntent. The interval has no default here, so a
// SetupIntent without complete metadata cannot start a trial.
export const trialSetupMetadataSchema = z.object({
  teamId: teamIdField(),
  planId: z.enum(paidPlanIds),
  interval: z.enum(AVAILABLE_BILLING_INTERVALS),
});

export type TrialSetupMetadata = z.output<typeof trialSetupMetadataSchema>;

// Stripe does not document every redirect_status value. Only "succeeded" and "processing"
// continue a checkout, so any other value reads as "failed".
const redirectStatus = z.enum(["succeeded", "processing", "failed"]).catch("failed");

// The query a redirect-based payment method brings back to the billing page. Anyone can craft
// that link, so this only picks the next UI step; completeTrialAction re-verifies the SetupIntent.
export const paymentReturnSchema = z.object({
  setupIntentId: idField().nullish(),
  paymentIntentId: idField().nullish(),
  redirectStatus: redirectStatus.nullish(),
});

export const cancelSubscriptionSchema = z.object({
  teamId: teamIdField(),
  atPeriodEnd: z.boolean().prefault(true),
});

export const teamBillingSchema = z.object({
  teamId: teamIdField(),
});

// Sets the ABSOLUTE quantity of one add-on on the team's subscription (0 removes it).
// addonId is a plain string here — the catalog is data downstream projects edit, so
// membership (and the per-addon maxQuantity cap) is validated in the action.
export const updateAddonQuantitySchema = z.object({
  teamId: teamIdField(),
  addonId: idField(),
  quantity: z.number().int().min(0).max(ADDON_MAX_QUANTITY),
});
