/** @aiPurpose Expose native discounts/checkout capabilities and explicit adapters. */
export { createCheckoutDiscountService } from "./service";
export { createLegacyCheckoutService, legacyCheckoutIdentity } from "./legacy";
export { resolveLegacyCheckoutProduct } from "./legacy-product";
export type { CheckoutDiscountService, CheckoutDiscountAdmission, CheckoutDiscountContext, CheckoutDiscountSelection, CheckoutDiscountSnapshot } from "./contracts";
export type { LegacyCheckoutService, LegacyCheckoutDependencies, LegacyCheckoutRequest } from "./contracts";
export { createCheckoutOfferReader, resolveCheckoutDiscountActor } from "./offers";
