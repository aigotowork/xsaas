/** @aiPurpose Pure selection of operational intent and provider-ready feature enablement. */
import { FEATURE_KEYS, type FeatureOverride, type RuntimeFeatures, type RuntimeFeatureState, type ServerConfig } from "@xsaas/saas-server/contracts/configuration.ts";

/**
 * @aiPurpose Merge declared overrides with deployment defaults and readiness.
 * @aiUsage Pass one deployment snapshot and its persisted override rows; no I/O occurs here.
 */
export function selectRuntimeFeatures({ config, overrides }: {
  config: ServerConfig;
  overrides: readonly FeatureOverride[];
}): RuntimeFeatures {
  const persisted = new Map(overrides.map((override) => [override.key, override]));
  const states = FEATURE_KEYS.map((key) => {
    const override = persisted.get(key);
    const defaultValue = config.switches[key];
    const overrideValue = override?.overrideValue ?? null;
    const requested = overrideValue ?? defaultValue;
    const configured = config.features[key === "billingCheckout" ? "billing" : key].configured;
    const state: RuntimeFeatureState = {
      key,
      defaultValue,
      overrideValue,
      requested,
      configured,
      enabled: requested && configured && (key !== "turnstile" || !config.testMode),
      revision: override?.revision ?? 0,
      updatedAt: override?.updatedAt ?? null,
      updatedByUserId: override?.updatedByUserId ?? null,
    };
    return [key, state] as const;
  });
  // Every declared key is constructed above; arbitrary stored keys never enter the result.
  return Object.fromEntries(states) as RuntimeFeatures;
}
