/** @aiPurpose Exercise feature intent, provider readiness and inherit revision selection. */
import { describe, expect, test } from "vitest";

import { resolveConfig } from "../resolve";
import { FEATURE_KEYS, type FeatureKey, type FeatureOverride } from "./contracts";
import { selectRuntimeFeatures } from "./selector";

const configuredEnvironment = {
  GOOGLE_CLIENT_ID: "configured-client",
  GOOGLE_CLIENT_SECRET: "private-google-secret",
  GITHUB_CLIENT_ID: "configured-github-client",
  GITHUB_CLIENT_SECRET: "private-github-secret",
  OIDC_ISSUER_URL: "https://identity.example.test",
  OIDC_CLIENT_ID: "configured-oidc-client",
  OIDC_CLIENT_SECRET: "private-oidc-secret",
  OIDC_PROVIDER_ID: "company-sso",
  OIDC_PROVIDER_NAME: "Company SSO",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "public-site-key",
  TURNSTILE_SECRET_KEY: "private-captcha-secret",
  STRIPE_SECRET_KEY: "sk_test_fixture",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_fixture",
  STRIPE_WEBHOOK_SECRET: "whsec_fixture",
};

describe("runtime feature selection", () => {
  test("absent overrides inherit defaults and expose only declared safe state", () => {
    const config = resolveConfig({ environment: configuredEnvironment });
    const features = selectRuntimeFeatures({ config, overrides: [] });
    expect(Object.keys(features)).toEqual(FEATURE_KEYS);
    for (const key of FEATURE_KEYS) {
      expect(features[key]).toEqual({
        key, defaultValue: config.switches[key], overrideValue: null,
        requested: config.switches[key], configured: true, enabled: config.switches[key],
        revision: 0, updatedAt: null, updatedByUserId: null,
      });
    }
    expect(JSON.stringify(features)).not.toContain("private-");
    expect(JSON.stringify(features)).not.toContain("whsec_fixture");
  });

  test.each(FEATURE_KEYS)("an explicit off override disables only %s", (key) => {
    const config = resolveConfig({ environment: configuredEnvironment });
    const features = selectRuntimeFeatures({ config, overrides: [override({ key, value: false })] });
    expect(features[key]).toMatchObject({ requested: false, enabled: false, configured: true, revision: 1 });
    for (const other of FEATURE_KEYS.filter((candidate) => candidate !== key)) {
      expect(features[other].enabled).toBe(config.switches[other]);
    }
  });

  test("on overrides can enable deployment-off switches while readiness remains required", () => {
    const config = resolveConfig({ environment: {
      ...configuredEnvironment,
      FEATURE_GOOGLE_LOGIN_ENABLED: "false",
      FEATURE_GITHUB_LOGIN_ENABLED: "false",
      FEATURE_OIDC_LOGIN_ENABLED: "false",
      FEATURE_TURNSTILE_ENABLED: "false",
      FEATURE_BILLING_CHECKOUT_ENABLED: "false",
    } });
    const features = selectRuntimeFeatures({ config, overrides: FEATURE_KEYS.map((key) => override({ key, value: true })) });
    for (const key of FEATURE_KEYS) {
      expect(features[key]).toMatchObject({ defaultValue: key === "apiKeys", overrideValue: true, requested: true, enabled: true });
    }
    const unconfigured = selectRuntimeFeatures({
      config: resolveConfig({ environment: {} }),
      overrides: FEATURE_KEYS.map((key) => override({ key, value: true })),
    });
    for (const key of FEATURE_KEYS) {
      expect(unconfigured[key]).toMatchObject({
        requested: true,
        configured: key === "apiKeys",
        enabled: key === "apiKeys",
      });
    }
  });

  test("Turnstile test mode applies after merging intent and leaves other providers enabled", () => {
    const features = selectRuntimeFeatures({
      config: resolveConfig({ environment: { ...configuredEnvironment, APP_TEST_MODE: "true" } }),
      overrides: [override({ key: "turnstile", value: true })],
    });
    expect(features.turnstile).toMatchObject({ requested: true, configured: true, enabled: false });
    expect(features.googleLogin.enabled).toBe(true);
    expect(features.billingCheckout.enabled).toBe(true);
  });

  test.each([
    ["googleLogin", "FEATURE_GOOGLE_LOGIN_ENABLED"],
    ["githubLogin", "FEATURE_GITHUB_LOGIN_ENABLED"],
    ["oidcLogin", "FEATURE_OIDC_LOGIN_ENABLED"],
  ] as const)("%s inherit retains its revision and tracks the current deployment default", (key, switchName) => {
    const overrides = [{ ...override({ key, value: null }), revision: 4 }];
    for (const defaultValue of [true, false]) {
      const features = selectRuntimeFeatures({
        config: resolveConfig({ environment: { ...configuredEnvironment, [switchName]: String(defaultValue) } }),
        overrides,
      });
      expect(features[key]).toMatchObject({
        defaultValue, requested: defaultValue, enabled: defaultValue, overrideValue: null, revision: 4,
        updatedByUserId: "admin-fixture",
      });
    }
  });

  test("undeclared stored keys cannot expand the runtime surface", () => {
    const features = selectRuntimeFeatures({
      config: resolveConfig({ environment: configuredEnvironment }),
      overrides: [override({ key: "undeclared" as FeatureKey, value: true })],
    });
    expect(Object.keys(features)).toEqual(FEATURE_KEYS);
  });
});

function override({ key, value }: { key: FeatureKey; value: boolean | null }): FeatureOverride {
  return { key, overrideValue: value, revision: 1, updatedAt: "2026-01-01T00:00:00.000Z", updatedByUserId: "admin-fixture" };
}
