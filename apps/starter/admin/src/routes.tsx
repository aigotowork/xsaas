import {
  identityAdminFeature, billingAdminFeature, cmsAdminFeature,
  supportAdminFeature, discoveryAdminFeature, platformAdminFeature,
} from "@xsaas/saas-admin/composition/features.ts";
import type { AdminFeatureContribution } from "@xsaas/saas-admin/composition/contracts.ts";

/**
 * @aiPurpose Select the management capabilities installed by the starter application.
 * @aiUsage Add product-owned contributions here; shared routes and navigation derive from these same values.
 */
export const starterAdminFeatures: readonly AdminFeatureContribution[] = [
  identityAdminFeature, billingAdminFeature, cmsAdminFeature,
  supportAdminFeature, discoveryAdminFeature, platformAdminFeature,
];
