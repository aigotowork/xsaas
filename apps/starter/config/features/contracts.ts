/** Core feature identities and wire contracts are shared; deployment defaults and overrides stay app-owned. */
export {
  FEATURE_KEYS, FEATURE_OVERRIDE_REASON_MAX_LENGTH, FEATURE_OVERRIDE_ACTOR_MAX_LENGTH,
  FEATURE_OVERRIDE_HISTORY_LIMIT, FEATURE_OVERRIDE_ERRORS,
} from "@xsaas/saas-server/contracts/configuration.ts";
export type {
  FeatureKey, FeatureOverride, RuntimeFeatureState, RuntimeFeatures,
  UpdateFeatureOverrideInput, FeatureOverrideChange,
} from "@xsaas/saas-server/contracts/configuration.ts";
