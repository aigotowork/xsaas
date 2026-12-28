import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { getConfigDefinitions } from "./definitions";
import type { FeatureOverride } from "./features/contracts";

const { readOverrides } = vi.hoisted(() => ({ readOverrides: vi.fn<() => Promise<FeatureOverride[]>>(async () => []) }));
vi.mock("./features/store", () => ({ readFeatureOverrides: readOverrides }));

vi.mock("server-only", () => ({}));

vi.mock("react", () => ({
  cache: <T extends (...args: never[]) => unknown>(callback: T) => callback,
}));

const originalEnv = process.env;

describe("getPublicConfig", () => {
  beforeEach(() => {
    vi.resetModules();
    readOverrides.mockReset().mockResolvedValue([]);
    process.env = { ...originalEnv };
    for (const { name } of getConfigDefinitions({ priceKeys: Object.keys(originalEnv) })) {
      process.env[name] = "";
    }
  });

  afterEach(() => {
    process.env = originalEnv;
  });

  test.each([{ publishableKey: "" }, { publishableKey: "pk_test_public_fixture" }])(
    "returns only the public projection with publishable key $publishableKey",
    async ({ publishableKey }) => {
      process.env = {
        ...process.env,
        GOOGLE_CLIENT_ID: "google-client-id",
        GOOGLE_CLIENT_SECRET: "google-client-secret",
        TURNSTILE_SECRET_KEY: "turnstile-secret",
        NEXT_PUBLIC_TURNSTILE_SITE_KEY: "turnstile-site-key",
        NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY: publishableKey,
        TEST_MODE: "false",
      };

      const flags = await import("./flags");

      expect(flags.getPublicConfig).toBeTypeOf("function");
      await expect(flags.getPublicConfig()).resolves.toEqual({
        authProviders: [{ id: "google", name: "Google", type: "social" }],
        isGoogleSSOEnabled: true,
        isTurnstileEnabled: true,
        turnstileSiteKey: "turnstile-site-key",
        isBillingEnabled: false,
        isBillingCheckoutEnabled: false,
        stripePublishableKey: publishableKey || null,
        analytics: { enabled: false, state: "off", measurementId: null },
      });
      expect(readOverrides).toHaveBeenCalledOnce();
    },
  );

  test("projects provider admission and readiness from one feature snapshot per HTTP invocation", async () => {
    process.env.GOOGLE_CLIENT_ID = "google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "google-client-secret";
    const disabledGoogle: FeatureOverride = { key: "googleLogin", overrideValue: false, revision: 1, updatedAt: new Date().toISOString(), updatedByUserId: "operator" };
    readOverrides.mockResolvedValueOnce([disabledGoogle]).mockResolvedValueOnce([]);
    const { getPublicConfig } = await import("./flags");

    expect(await getPublicConfig()).toMatchObject({ authProviders: [], isGoogleSSOEnabled: false });
    expect(readOverrides).toHaveBeenCalledOnce();
    expect(await getPublicConfig()).toMatchObject({ authProviders: [{ id: "google", name: "Google", type: "social" }], isGoogleSSOEnabled: true });
    expect(readOverrides).toHaveBeenCalledTimes(2);
  });

  test("reports billing enabled and exposes the publishable key when Stripe is configured", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_123";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_123";
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_123";

    const flags = await import("./flags");

    const config = await flags.getPublicConfig();
    expect(config.isBillingEnabled).toBe(true);
    expect(config.stripePublishableKey).toBe("pk_test_123");
  });

  test("keeps lifecycle readiness when new checkout is disabled", async () => {
    process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_fixture";
    process.env.FEATURE_BILLING_CHECKOUT_ENABLED = "false";

    const flags = await import("./flags");
    expect(flags.isBillingEnabled()).toBe(true);
    expect(await flags.isBillingCheckoutEnabled()).toBe(false);
    expect(await flags.getPublicConfig()).toMatchObject({ isBillingEnabled: true, isBillingCheckoutEnabled: false });
  });

  test("public and server checks honor persisted switches while lifecycle readiness stays available", async () => {
    process.env.GOOGLE_CLIENT_ID = "google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "private-google-secret";
    process.env.STRIPE_SECRET_KEY = "sk_test_fixture";
    process.env.STRIPE_WEBHOOK_SECRET = "whsec_fixture";
    process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY = "pk_test_fixture";
    readOverrides.mockResolvedValue([
      { key: "googleLogin", overrideValue: false, revision: 1, updatedAt: new Date().toISOString(), updatedByUserId: "private-operator" },
      { key: "billingCheckout", overrideValue: false, revision: 2, updatedAt: new Date().toISOString(), updatedByUserId: "private-operator" },
    ]);
    const flags = await import("./flags");
    expect(await flags.isGoogleSSOEnabled()).toBe(false);
    expect(await flags.isBillingCheckoutEnabled()).toBe(false);
    expect(flags.isBillingEnabled()).toBe(true);
    const config = await flags.getPublicConfig();
    expect(config).toMatchObject({ isGoogleSSOEnabled: false, isBillingEnabled: true, isBillingCheckoutEnabled: false });
    expect(JSON.stringify(config)).not.toMatch(/private-google-secret|private-operator|revision|overrideValue/);
  });

  test("a persisted on value replaces the deployment default but still requires credentials", async () => {
    process.env.FEATURE_GOOGLE_LOGIN_ENABLED = "false";
    process.env.GOOGLE_CLIENT_ID = "google-client-id";
    process.env.GOOGLE_CLIENT_SECRET = "google-client-secret";
    readOverrides.mockResolvedValue([{ key: "googleLogin", overrideValue: true, revision: 1, updatedAt: new Date().toISOString(), updatedByUserId: "operator" }]);
    const flags = await import("./flags");
    expect(await flags.isGoogleSSOEnabled()).toBe(true);
    process.env.GOOGLE_CLIENT_SECRET = "";
    expect(await flags.isGoogleSSOEnabled()).toBe(false);
  });

  test("persistence failure never silently re-enables a disabled feature", async () => {
    readOverrides.mockRejectedValue(new Error("storage unavailable"));
    const flags = await import("./flags");
    await expect(flags.isBillingCheckoutEnabled()).rejects.toThrow();
    await expect(flags.getPublicConfig()).rejects.toThrow();
  });
});
