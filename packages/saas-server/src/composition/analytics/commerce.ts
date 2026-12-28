/** @aiPurpose Select the application Billing capabilities for commercial facts and recovery. */
import "server-only";
import { requireApplicationBilling } from "../billing/application";
import { createCommerceAnalyticsComposition } from "./commerce-service";

export function createApplicationCommerceAnalytics() {
  return createCommerceAnalyticsComposition({ billing: requireApplicationBilling() });
}
