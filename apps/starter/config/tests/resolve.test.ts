import { describe, expect, test } from "vitest";

import type { ConfigEnvironment } from "../contracts.ts";
import { CONFIG_VARIABLE_DEFINITIONS, getConfigDefinitions } from "../definitions.ts";
import { projectPublicConfig } from "../public.ts";
import { resolveConfig, resolveConfigDiagnostics } from "../resolve.ts";

const PROVIDERS = {
  GOOGLE_CLIENT_ID: "synthetic-google-client",
  GOOGLE_CLIENT_SECRET: "synthetic-google-secret",
  GITHUB_CLIENT_ID: "synthetic-github-client",
  GITHUB_CLIENT_SECRET: "synthetic-github-secret",
  OIDC_ISSUER_URL: "https://identity.example.test",
  OIDC_CLIENT_ID: "synthetic-oidc-client",
  OIDC_CLIENT_SECRET: "synthetic-oidc-secret",
  OIDC_PROVIDER_ID: "company-sso",
  OIDC_PROVIDER_NAME: "Company SSO",
  NEXT_PUBLIC_TURNSTILE_SITE_KEY: "synthetic-turnstile-site",
  TURNSTILE_SECRET_KEY: "synthetic-turnstile-secret",
  STRIPE_SECRET_KEY: "sk_test_synthetic",
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: "pk_test_synthetic",
  STRIPE_WEBHOOK_SECRET: "whsec_synthetic",
};

describe("configuration resolution", () => {
  test.each([[undefined, false], ["false", false], ["true", true], ["TRUE", false]])("indexing requires explicit valid production input %s", (value, enabled) => {
    const config = resolveConfig({ environment: { FEATURE_SEO_INDEXING_ENABLED: value } });
    expect(config.seo.indexingEnabled).toBe(enabled);
    expect(config.cms.enabled).toBe(true);
    expect(config.issues).toEqual(value === "TRUE"
      ? [{ key: "FEATURE_SEO_INDEXING_ENABLED", reason: "invalid", message: "invalid_value" }]
      : []);
  });

  test.each([
    [undefined, true], [" ", true], ["true", true], [" false ", false], ["TRUE", false],
  ])("CMS deployment capability %s resolves to %s without changing operational features", (value, enabled) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, FEATURE_CMS_ENABLED: value } });
    expect(config.cms.enabled).toBe(enabled);
    expect(Object.values(config.features).every((feature) => feature.configured && feature.enabled)).toBe(true);
    expect(config.issues).toEqual(value === "TRUE"
      ? [{ key: "FEATURE_CMS_ENABLED", reason: "invalid", message: "invalid_value" }]
      : []);
  });

  test("blank optional integrations remain disabled without blocking the app", () => {
    const environment = Object.fromEntries(CONFIG_VARIABLE_DEFINITIONS.map(({ name }) => [name, " \n\t "]));
    const config = resolveConfig({ environment });
    expect(config.issues).toEqual([]);
    expect(config.google.clientSecret).toBeUndefined();
    expect(config.billing.hasConfiguration).toBe(false);
    expect(config.testMode).toBe(false);
    expect(config.switches).toEqual({ googleLogin: true, githubLogin: true, oidcLogin: true, turnstile: true, billingCheckout: true, promotionAdmissions: false, apiKeys: true });
    expect([config.features.googleLogin, config.features.githubLogin, config.features.oidcLogin, config.features.turnstile, config.features.billing]
      .every((feature) => !feature.configured && !feature.enabled)).toBe(true);
    expect(config.features.apiKeys).toEqual({ configured: true, enabled: true, missingKeys: [] });
    expect(projectPublicConfig({ config })).toEqual({
      authProviders: [],
      isGoogleSSOEnabled: false,
      isTurnstileEnabled: false,
      turnstileSiteKey: null,
      isBillingEnabled: false,
      isBillingCheckoutEnabled: false,
      stripePublishableKey: null,
      analytics: { enabled: false, state: "off", measurementId: null },
    });
  });

  test("accepts bounded synthetic credentials and trims scalar inputs", () => {
    const environment = Object.fromEntries(Object.entries(PROVIDERS).map(([name, value]) => [name, ` ${value} `]));
    const config = resolveConfig({ environment });
    expect(config.issues).toEqual([]);
    expect(config.google.clientId).toBe(PROVIDERS.GOOGLE_CLIENT_ID);
    expect(config.billing.secretKey).toBe(PROVIDERS.STRIPE_SECRET_KEY);
    expect(Object.values(config.features).every((feature) => feature.configured && feature.enabled)).toBe(true);
  });

  test("partial Google configuration diagnoses its missing peer and leaves billing operational", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, GOOGLE_CLIENT_SECRET: "  " } });
    expect(config.features.googleLogin).toEqual({ configured: false, enabled: false, missingKeys: ["GOOGLE_CLIENT_SECRET"] });
    expect(config.features.billing.enabled).toBe(true);
    expect(config.issues).toEqual([{ key: "GOOGLE_CLIENT_SECRET", reason: "missing", message: "required_for_feature" }]);
    const diagnostics = resolveConfigDiagnostics({ environment: { GOOGLE_CLIENT_ID: PROVIDERS.GOOGLE_CLIENT_ID } });
    expect(diagnostics.variables.find(({ definition }) => definition.name === "GOOGLE_CLIENT_SECRET")?.status).toBe("missing");
    expect(diagnostics.variables.find(({ definition }) => definition.name === "STRIPE_SECRET_KEY")?.status).toBe("unset");
  });

  test("explicitly opting into an unconfigured feature reports its missing required values", () => {
    const config = resolveConfig({ environment: { FEATURE_GOOGLE_LOGIN_ENABLED: "true" } });
    expect(config.issues.map(({ key }) => key).sort()).toEqual(["GOOGLE_CLIENT_ID", "GOOGLE_CLIENT_SECRET"]);
    expect(config.features.googleLogin.enabled).toBe(false);
  });

  test.each([
    ["FEATURE_GOOGLE_LOGIN_ENABLED", "googleLogin"],
    ["FEATURE_GITHUB_LOGIN_ENABLED", "githubLogin"],
    ["FEATURE_OIDC_LOGIN_ENABLED", "oidcLogin"],
    ["FEATURE_TURNSTILE_ENABLED", "turnstile"],
    ["FEATURE_BILLING_CHECKOUT_ENABLED", "billing"],
  ] as const)("%s disables only %s while preserving readiness", (name, feature) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, [name]: "false" } });
    expect(config.features[feature]).toMatchObject({ configured: true, enabled: false });
    expect(Object.entries(config.features).filter(([key]) => key !== feature).every(([, state]) => state.enabled)).toBe(true);
    expect(config.issues).toEqual([]);
    expect(projectPublicConfig({ config }).isBillingEnabled).toBe(true);
  });

  test("checkout switch preserves credentials and settlement readiness", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, FEATURE_BILLING_CHECKOUT_ENABLED: "false" } });
    expect(config.billing.hasConfiguration).toBe(true);
    expect(config.billing.webhookSecret).toBe(PROVIDERS.STRIPE_WEBHOOK_SECRET);
    expect(projectPublicConfig({ config })).toMatchObject({ isBillingEnabled: true, isBillingCheckoutEnabled: false });
  });

  test.each([[undefined, false], ["true", true], ["false", false], ["TRUE", false]] as const)("promotion admission %s is independent of payment readiness", (value, enabled) => {
    const config = resolveConfig({ environment: { FEATURE_PROMOTION_ADMISSIONS_ENABLED: value } });
    expect(config.switches.promotionAdmissions).toBe(enabled);
    expect(config.features.billing.configured).toBe(false);
    expect(config.issues).toEqual(value === "TRUE"
      ? [{ key: "FEATURE_PROMOTION_ADMISSIONS_ENABLED", reason: "invalid", message: "invalid_value" }]
      : []);
  });

  test.each(["1", "TRUE", "False", "yes", "false\ntrue"])("invalid switch %s fails closed only for its feature", (value) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, FEATURE_GOOGLE_LOGIN_ENABLED: value } });
    expect(config.features.googleLogin).toMatchObject({ configured: true, enabled: false });
    expect(config.features.turnstile.enabled).toBe(true);
    expect(config.features.billing.enabled).toBe(true);
    expect(config.issues).toEqual([{ key: "FEATURE_GOOGLE_LOGIN_ENABLED", reason: "invalid", message: "invalid_value" }]);
  });

  test("application test mode bypasses Turnstile while preserving configured state", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, APP_TEST_MODE: "true" } });
    expect(config.features.turnstile).toMatchObject({ configured: true, enabled: false });
    expect(projectPublicConfig({ config }).isTurnstileEnabled).toBe(false);
    expect(resolveConfig({ environment: { ...PROVIDERS, APP_TEST_MODE: "TRUE" } }).features.turnstile.enabled).toBe(true);
  });

  test("oversized credentials are rejected without affecting other providers", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, GOOGLE_CLIENT_SECRET: "private-oversized-value".repeat(1000) } });
    expect(config.google.clientSecret).toBeUndefined();
    expect(config.features.googleLogin.configured).toBe(false);
    expect(config.features.billing.enabled).toBe(true);
    expect(config.issues).toEqual([{ key: "GOOGLE_CLIENT_SECRET", reason: "invalid", message: "invalid_value" }]);
    expect(JSON.stringify(config.issues)).not.toContain("private-oversized-value");
  });

  test("malformed email and site origins produce safe issues without breaking optional providers", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, EMAIL_FROM: "private-bad-email", NEXT_PUBLIC_SITE_URL: "https://user:private-password@example.com/path" } });
    expect(config.email.from).toBeUndefined();
    expect(config.site.url).toBeUndefined();
    expect(config.features.googleLogin.enabled).toBe(true);
    expect(config.issues.map(({ key }) => key).sort()).toEqual(["EMAIL_FROM", "NEXT_PUBLIC_SITE_URL"]);
    expect(JSON.stringify(config.issues)).not.toMatch(/private-bad-email|private-password/);
  });

  test("validates the CMS service origin without disabling unrelated features", () => {
    const config = resolveConfig({ environment: { ICONIFY_API_ORIGIN: " https://icons.example.test/ " } });
    expect(config.cms.iconifyApiOrigin).toBe("https://icons.example.test");
    const invalid = resolveConfig({ environment: { ...PROVIDERS, ICONIFY_API_ORIGIN: "https://user:private@example.test/path" } });
    expect(invalid.cms.iconifyApiOrigin).toBeUndefined();
    expect(invalid.features.googleLogin.enabled).toBe(true);
    expect(invalid.issues).toEqual([{ key: "ICONIFY_API_ORIGIN", reason: "invalid", message: "invalid_value" }]);
  });

  test.each(["invalid-mode", "live"])("invalid or mismatched scope %s preserves lifecycle readiness and refuses commerce scope", (mode) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, STRIPE_MODE: mode } });
    expect(config.billing.mode).toBe("test");
    expect(config.billing.scopeValid).toBe(false);
    expect(config.features.billing.configured).toBe(true);
    expect(config.issues).toContainEqual(expect.objectContaining({ key: "STRIPE_MODE", reason: "invalid" }));
    expect(config.features.googleLogin.enabled).toBe(true);
  });

  test("derives live mode without requiring any provider call", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, STRIPE_SECRET_KEY: "rk_live_synthetic", STRIPE_MODE: "live" } });
    expect(config.billing).toMatchObject({ mode: "live", expectedMode: "live", scopeValid: true });
  });

  test("dynamic prices work for arbitrary forked catalogs without accepting arbitrary env names", () => {
    const name = "STRIPE_PRICE_FORKED_RESEARCH_ADDON_YEAR";
    const config = resolveConfig({ environment: { [name]: " price_forked ", STRIPE_PRICE_EMPTY: " ", UNRELATED_PRIVATE_VALUE: "private-sentinel", "STRIPE_PRICE_BAD-NAME": "price_invalid" } });
    expect(config.billing.prices).toEqual({ [name]: "price_forked" });
    const definitions = getConfigDefinitions({ priceKeys: [name, name, "UNRELATED_PRIVATE_VALUE", "STRIPE_PRICE_BAD-NAME"] });
    expect(definitions.filter((definition) => definition.name === name)).toHaveLength(1);
    expect(definitions.some((definition) => definition.name === "UNRELATED_PRIVATE_VALUE")).toBe(false);
    expect(definitions.some((definition) => definition.name === "STRIPE_PRICE_BAD-NAME")).toBe(false);
  });

  test("public projection allows only explicitly selected fields", () => {
    const config = resolveConfig({ environment: { ...PROVIDERS, CLOUDFLARE_API_TOKEN: "private-cloudflare", GITHUB_TOKEN: "private-github", STRIPE_PRICE_FORKED: "price_server_only" } });
    const result = projectPublicConfig({ config });
    expect(Object.keys(result).sort()).toEqual(["analytics", "authProviders", "isBillingCheckoutEnabled", "isBillingEnabled", "isGoogleSSOEnabled", "isTurnstileEnabled", "stripePublishableKey", "turnstileSiteKey"].sort());
    const serialized = JSON.stringify(result);
    for (const value of [PROVIDERS.GOOGLE_CLIENT_SECRET, PROVIDERS.TURNSTILE_SECRET_KEY, PROVIDERS.STRIPE_SECRET_KEY, PROVIDERS.STRIPE_WEBHOOK_SECRET, "private-cloudflare", "private-github", "price_server_only"]) {
      expect(serialized).not.toContain(value);
    }
  });

  test("admin diagnostics omit all values including public and invalid values", () => {
    const environment: ConfigEnvironment = Object.fromEntries(CONFIG_VARIABLE_DEFINITIONS.map(({ name }, index) => [name, `runtime-private-sentinel-${index}`]));
    const diagnostics = resolveConfigDiagnostics({ environment });
    const serialized = JSON.stringify(diagnostics);
    expect(serialized).not.toContain("runtime-private-sentinel");
    expect(diagnostics.variables).toHaveLength(CONFIG_VARIABLE_DEFINITIONS.length);
    expect(diagnostics.variables.find(({ definition }) => definition.name === "STRIPE_MODE")?.status).toBe("invalid");
    expect(diagnostics.variables.find(({ definition }) => definition.name === "GOOGLE_CLIENT_SECRET")?.status).toBe("configured");
  });
});
