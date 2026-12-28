/** @aiPurpose Expose native discounts/resources capabilities and explicit adapters. */
export { createDiscountResourcesService } from "./service";
export { createStripeDiscountResourcesProvider } from "./stripe";
export type { DiscountResourcesService, DiscountResourcesProvider, DiscountResourcesDependencies } from "./contracts";
export type { DiscountResourcesRepo } from "@xsaas/saas-server/modules/promotion/repository/index.ts";
export { loadDiscountResourcesContext } from "./context";
export type { DiscountResourcesContext } from "./contracts";
