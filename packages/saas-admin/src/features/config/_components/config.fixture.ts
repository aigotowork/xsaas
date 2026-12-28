/** @aiPurpose Supply safe configuration projections and a typed override Action substitute for browser scenes. */
import { fn } from "storybook/test";
import type { updateFeatureOverrideAction } from "@xsaas/app/generated/browser/administration.ts";
import { resolveConfig, resolveConfigDiagnostics } from "@xsaas/app/config/resolve.ts";
import { selectRuntimeFeatures } from "@xsaas/app/config/features/selector.ts";
import type { FeatureOverrideChange } from "@xsaas/app/config/features/contracts.ts";

const environment = {
  FEATURE_GOOGLE_LOGIN_ENABLED: "true",
  FEATURE_TURNSTILE_ENABLED: "invalid-scene-switch",
  GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-SCENARIO",
  GOOGLE_ANALYTICS_PROPERTY_ID: "invalid-property-id",
};
const changedAt = "2026-04-10T12:00:00.000Z";

export const configDiagnosticsFixture = resolveConfigDiagnostics({ environment });
export const runtimeFeaturesFixture = selectRuntimeFeatures({ config: resolveConfig({ environment }), overrides: [{ key: "apiKeys", overrideValue: false, revision: 2, updatedAt: changedAt, updatedByUserId: "staff-fixture" }] });
export const featureHistoryFixture: FeatureOverrideChange[] = [{ key: "apiKeys", revision: 2, previousValue: null, value: false, actorId: "staff-fixture", changedAt, reason: "Pause issuance during a controlled credential review." }];

/** @aiPurpose Stand in for the generated Action with its original native signature. @aiUsage Host alias exports this spy; story beforeEach selects success/conflict and clears calls. */
export const featureOverrideActionFixture = fn<typeof updateFeatureOverrideAction>().mockImplementation(async (input) => ({
  data: { key: input.key, overrideValue: input.value, revision: input.expectedRevision + 1, updatedAt: changedAt, updatedByUserId: "staff-fixture" },
}));
