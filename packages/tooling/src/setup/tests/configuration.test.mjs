import { describe, expect, test } from "vitest";

import { describeSetupVariable, getSetupDefinition, inspectSetupAnalytics, selectSetupEnvironment, selectSetupTurnstile } from "../configuration.ts";
import { SETUP_PROXY_NAMES } from "../environment.ts";

describe("setup configuration metadata", () => {
  test("Turnstile preparation uses explicit inputs and declarations without a runtime-mode guess", () => {
    expect(selectSetupTurnstile({ environment: {}, vars: { FEATURE_TURNSTILE_ENABLED: "false" } })).toBe(false);
    expect(selectSetupTurnstile({ environment: { FEATURE_TURNSTILE_ENABLED: " true " }, vars: { FEATURE_TURNSTILE_ENABLED: "false" } })).toBe(true);
    expect(selectSetupTurnstile({ environment: { FEATURE_TURNSTILE_ENABLED: "false" }, vars: { FEATURE_TURNSTILE_ENABLED: "true" } })).toBe(false);
    expect(() => selectSetupTurnstile({ environment: {} })).toThrow(/Select FEATURE_TURNSTILE_ENABLED/);
    expect(() => selectSetupTurnstile({ environment: { FEATURE_TURNSTILE_ENABLED: "automatic" } })).toThrow(/Select FEATURE_TURNSTILE_ENABLED/);
  });

  test("keeps canonical proxy names and aliases local without synchronizing credential-bearing addresses", () => {
    const names = SETUP_PROXY_NAMES.flatMap((name) => [name, name.toLowerCase()]);
    const environment = Object.fromEntries(names.map((name) => [name, name.toUpperCase() === "NO_PROXY" ? "internal.example" : "http://synthetic:private@127.0.0.1:8123"]));
    for (const name of names) {
      const definition = getSetupDefinition(name);
      expect(definition).toMatchObject({ group: "proxy", destinations: ["local"], activation: "local", setupSync: false, sensitive: name.toUpperCase() !== "NO_PROXY" });
    }
    for (const destination of ["local", "worker-var", "worker-secret", "github-variable", "github-secret"]) {
      expect(selectSetupEnvironment({ environment, destination })).toEqual({});
    }
  });

  test("synchronizes all declared switches while retaining false and fork price keys", () => {
    const environment = { FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_TURNSTILE_ENABLED: "true", FEATURE_BILLING_CHECKOUT_ENABLED: "false", STRIPE_PRICE_FORK_PRODUCT_YEAR: "price_fork", FEATURE_ANALYTICS_ENABLED: "false", GOOGLE_ANALYTICS_MEASUREMENT_ID: " G-SYNTHETIC1 ", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789", NEXT_PUBLIC_UNDECLARED: "private-sentinel", UNRELATED: "private-sentinel" };
    for (const destination of ["worker-var", "github-variable"]) {
      const analytics = destination === "worker-var" ? { FEATURE_ANALYTICS_ENABLED: "false", GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-SYNTHETIC1", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789" } : {};
      expect(selectSetupEnvironment({ environment, destination })).toEqual({ FEATURE_GOOGLE_LOGIN_ENABLED: "false", FEATURE_TURNSTILE_ENABLED: "true", FEATURE_BILLING_CHECKOUT_ENABLED: "false", STRIPE_PRICE_FORK_PRODUCT_YEAR: "price_fork", ...analytics });
    }
  });

  test("keeps manual inputs and bootstrap passwords out of automatic synchronization", () => {
    const environment = { SETUP_ADMIN_PASSWORD: "private-sentinel", SETUP_GOOGLE_CLIENT: "private-file.json", GITHUB_TOKEN: "private-sentinel", GOOGLE_ANALYTICS_API_SECRET: "private-mp-sentinel", STRIPE_ACCOUNT_ID: "acct_manual", STRIPE_MODE: "test", EMAIL_FROM: "manual@example.com", APP_TEST_MODE: "true", CLOUDFLARE_S3_SECRET_KEY: "private-sentinel", GOOGLE_CLIENT_SECRET: "google-private", STRIPE_WEBHOOK_SECRET: "webhook-private" };
    expect(selectSetupEnvironment({ environment, destination: "worker-secret" })).toEqual({ GOOGLE_CLIENT_SECRET: "google-private", STRIPE_WEBHOOK_SECRET: "webhook-private" });
    expect(selectSetupEnvironment({ environment, destination: "github-variable" })).toEqual({});
    expect(selectSetupEnvironment({ environment, destination: "local" })).toEqual({ GOOGLE_CLIENT_SECRET: "google-private", STRIPE_WEBHOOK_SECRET: "webhook-private" });
  });

  test("rejects invalid switches without disclosing values and ignores blanks", () => {
    expect(() => selectSetupEnvironment({ environment: { FEATURE_TURNSTILE_ENABLED: "private-sentinel" }, destination: "worker-var" })).toThrow(/^FEATURE_TURNSTILE_ENABLED must be true or false\./);
    expect(selectSetupEnvironment({ environment: { FEATURE_TURNSTILE_ENABLED: "  " }, destination: "worker-var" })).toEqual({});
    expect(selectSetupEnvironment({ environment: { FEATURE_TURNSTILE_ENABLED: " false " }, destination: "worker-var" })).toEqual({ FEATURE_TURNSTILE_ENABLED: "false" });
  });

  test("synchronizes auth secrets only to Worker secrets and keeps OAuth separate from the statistics token", () => {
    const secrets = { AUTH_SECRET: "private-auth-secret-with-at-least-32-characters", GITHUB_CLIENT_SECRET: "private-github-secret", OIDC_CLIENT_SECRET: "private-oidc-secret" };
    const variables = { GITHUB_CLIENT_ID: "github-oauth", OIDC_ISSUER_URL: "https://identity.example.test", OIDC_CLIENT_ID: "oidc-client", OIDC_PROVIDER_ID: "company", OIDC_PROVIDER_NAME: "Company SSO" };
    const environment = { ...secrets, ...variables, GITHUB_TOKEN: "private-statistics-token" };
    expect(selectSetupEnvironment({ environment, destination: "worker-secret" })).toEqual(secrets);
    expect(selectSetupEnvironment({ environment, destination: "worker-var" })).toEqual(variables);
    expect(selectSetupEnvironment({ environment, destination: "github-variable" })).toEqual({});
    expect(selectSetupEnvironment({ environment, destination: "github-secret" })).toEqual({});
  });

  test("uses canonical purpose, source and destinations in input guidance", () => {
    const definition = getSetupDefinition("STRIPE_SECRET_KEY");
    const guidance = describeSetupVariable(definition.name);
    for (const text of [definition.description, definition.source, definition.requirement, ...definition.destinations]) {
      expect(guidance).toContain(text);
    }
  });

  test("Analytics inspection supports browser-only setup and keeps identifiers and secrets out of output", () => {
    const environment = { FEATURE_ANALYTICS_ENABLED: "true", GOOGLE_ANALYTICS_MEASUREMENT_ID: "G-SYNTHETIC1", GOOGLE_ANALYTICS_PROPERTY_ID: "123456789" };
    const browserOnly = inspectSetupAnalytics({ environment });
    expect(browserOnly.manualActions).toEqual([]);
    expect(browserOnly.messages.join(" ")).toContain("browser-only");
    const withSecret = inspectSetupAnalytics({ environment: { ...environment, GOOGLE_ANALYTICS_API_SECRET: "private-mp-sentinel" } });
    expect(withSecret.manualActions).toEqual([]);
    for (const value of [environment.GOOGLE_ANALYTICS_MEASUREMENT_ID, environment.GOOGLE_ANALYTICS_PROPERTY_ID, "private-mp-sentinel"]) {
      expect(JSON.stringify(withSecret)).not.toContain(value);
    }
    expect(inspectSetupAnalytics({ environment: { FEATURE_ANALYTICS_ENABLED: "true" } }).manualActions.join(" ")).toContain("GOOGLE_ANALYTICS_MEASUREMENT_ID");
    expect(inspectSetupAnalytics({ environment: {} }).manualActions).toEqual([]);
  });

  test.each(["GOOGLE_ANALYTICS_MEASUREMENT_ID", "GOOGLE_ANALYTICS_PROPERTY_ID"])("refuses invalid %s synchronization without echoing the value", (name) => {
    const select = () => selectSetupEnvironment({ environment: { [name]: "private-sentinel" }, destination: "worker-var" });
    expect(select).toThrow(`${name} is invalid.`);
    expect(select).not.toThrow(/private-sentinel/);
  });
});
