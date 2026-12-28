import { beforeEach, describe, expect, test, vi } from "vitest";

import type { FeatureOverride } from "../features/contracts";
import { selectRuntimeFeatures } from "../features/selector";

import { projectPublicConfig, selectAuthProviders } from "../public";
import { resolveConfig, resolveConfigDiagnostics } from "../resolve";

const OIDC = {
  OIDC_ISSUER_URL: "https://identity.example.test/tenant/",
  OIDC_CLIENT_ID: "private-oidc-client",
  OIDC_CLIENT_SECRET: "private-oidc-secret",
  OIDC_PROVIDER_ID: "company-sso",
  OIDC_PROVIDER_NAME: "Company SSO",
};
const PROVIDERS = {
  ...OIDC,
  AUTH_SECRET: "private-auth-secret-with-at-least-32-characters",
  GOOGLE_CLIENT_ID: "private-google-client",
  GOOGLE_CLIENT_SECRET: "private-google-secret",
  GITHUB_CLIENT_ID: "private-github-client",
  GITHUB_CLIENT_SECRET: "private-github-secret",
  GITHUB_TOKEN: "private-repository-token",
};

describe("Better Auth provider configuration", () => {
  test("builds native OIDC discovery configuration and keeps credentials off public metadata", () => {
    const config = resolveConfig({ environment: PROVIDERS });
    expect(config.issues).toEqual([]);
    expect(config.auth.secret).toBe(PROVIDERS.AUTH_SECRET);
    expect(config.auth.oidc).toEqual({
      providerId: OIDC.OIDC_PROVIDER_ID, name: OIDC.OIDC_PROVIDER_NAME,
      discoveryUrl: "https://identity.example.test/tenant/.well-known/openid-configuration",
      clientId: OIDC.OIDC_CLIENT_ID, clientSecret: OIDC.OIDC_CLIENT_SECRET, scopes: ["openid", "profile", "email"],
    });
    const publicConfig = projectPublicConfig({ config });
    expect(publicConfig.authProviders).toEqual([
      { id: "google", name: "Google", type: "social" },
      { id: "github", name: "GitHub", type: "social" },
      { id: OIDC.OIDC_PROVIDER_ID, name: OIDC.OIDC_PROVIDER_NAME, type: "oidc" },
    ]);
    const serialized = JSON.stringify([publicConfig, resolveConfigDiagnostics({ environment: PROVIDERS })]);
    for (const [key, value] of Object.entries(PROVIDERS)) {
      if (key !== "OIDC_PROVIDER_ID" && key !== "OIDC_PROVIDER_NAME") {
        expect(serialized).not.toContain(value);
      }
    }
  });

  test("leaves OIDC and GitHub absent when unconfigured and never treats a statistics token as OAuth", () => {
    const config = resolveConfig({ environment: { GITHUB_TOKEN: PROVIDERS.GITHUB_TOKEN } });
    expect(config.auth.oidc).toBeUndefined();
    expect(config.issues).toEqual([]);
    expect(selectAuthProviders({ config })).toEqual([]);
    expect(config.github.token).toBe(PROVIDERS.GITHUB_TOKEN);
  });

  test.each(Object.keys(OIDC))("missing %s disables OIDC and safely identifies the missing peer", (key) => {
    const config = resolveConfig({ environment: { ...OIDC, [key]: " " } });
    expect(config.auth.oidc).toBeUndefined();
    expect(selectAuthProviders({ config })).toEqual([]);
    expect(config.issues).toEqual([{ key, reason: "missing", message: "required_for_feature" }]);
  });

  test.each(["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"])("missing %s disables GitHub OAuth", (key) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, [key]: " " } });
    expect(selectAuthProviders({ config }).some((provider) => provider.id === "github")).toBe(false);
    expect(config.issues).toEqual([{ key, reason: "missing", message: "required_for_feature" }]);
  });

  test.each([
    ["OIDC_ISSUER_URL", "http://identity.example.test"],
    ["OIDC_ISSUER_URL", "https://user:private@identity.example.test"],
    ["OIDC_ISSUER_URL", "https://identity.example.test?private=secret"],
    ["OIDC_ISSUER_URL", "https://identity.example.test#private"],
    ["OIDC_PROVIDER_ID", "google"], ["OIDC_PROVIDER_ID", "github"], ["OIDC_PROVIDER_ID", "credential"],
    ["OIDC_PROVIDER_ID", "tenant/other"], ["OIDC_PROVIDER_ID", "A"], ["OIDC_PROVIDER_ID", "a".repeat(65)],
    ["OIDC_PROVIDER_NAME", "x".repeat(101)], ["OIDC_PROVIDER_NAME", "name\nother"],
    ["OIDC_CLIENT_SECRET", "x".repeat(4097)],
  ])("invalid %s remains disabled without leaking its value", (key, value) => {
    const config = resolveConfig({ environment: { ...OIDC, [key]: value } });
    expect(config.auth.oidc).toBeUndefined();
    expect(config.issues).toEqual([{ key, reason: "invalid", message: "invalid_value" }]);
    expect(JSON.stringify(projectPublicConfig({ config }))).not.toContain(value);
  });

  test.each(["x".repeat(31), "x".repeat(4097)])("rejects invalid signing secret length without disabling unrelated providers", (secret) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, AUTH_SECRET: secret } });
    expect(config.auth.secret).toBeUndefined();
    expect(config.issues).toEqual([{ key: "AUTH_SECRET", reason: "invalid", message: "invalid_value" }]);
    expect(selectAuthProviders({ config })).toHaveLength(3);
  });

  test.each([
    ["googleLogin", "FEATURE_GOOGLE_LOGIN_ENABLED", "google"],
    ["githubLogin", "FEATURE_GITHUB_LOGIN_ENABLED", "github"],
    ["oidcLogin", "FEATURE_OIDC_LOGIN_ENABLED", OIDC.OIDC_PROVIDER_ID],
  ] as const)("%s can pause and resume independently while preserving private configuration", (key, switchName, providerId) => {
    const config = resolveConfig({ environment: PROVIDERS });
    const otherIds = ["google", "github", OIDC.OIDC_PROVIDER_ID].filter((id) => id !== providerId);
    const originalConfig = structuredClone(config);
    for (const value of [false, true, null]) {
      const features = selectRuntimeFeatures({ config, overrides: [{
        key, overrideValue: value, revision: 3, updatedAt: "2026-11-03T00:00:00.000Z", updatedByUserId: "staff-fixture",
      }] });
      const providers = selectAuthProviders({ config, features });
      expect(providers.map((provider) => provider.id)).toEqual(value === false ? otherIds : ["google", "github", OIDC.OIDC_PROVIDER_ID]);
      expect(config).toEqual(originalConfig);
    }
    const deploymentOff = resolveConfig({ environment: { ...PROVIDERS, [switchName]: "false" } });
    expect(selectAuthProviders({ config: deploymentOff }).map((provider) => provider.id)).toEqual(otherIds);
    expect(deploymentOff.features[key]).toMatchObject({ configured: true, enabled: false });
    const diagnostics = resolveConfigDiagnostics({ environment: { ...PROVIDERS, [switchName]: "false" } });
    expect(diagnostics.features[key]).toEqual(deploymentOff.features[key]);
  });

  test.each([
    ["githubLogin", "FEATURE_GITHUB_LOGIN_ENABLED", ["GITHUB_CLIENT_ID", "GITHUB_CLIENT_SECRET"]],
    ["oidcLogin", "FEATURE_OIDC_LOGIN_ENABLED", Object.keys(OIDC)],
  ] as const)("%s explicit deployment opt-in reports absent prerequisites", (key, switchName, missingKeys) => {
    const config = resolveConfig({ environment: { [switchName]: "true" } });
    expect(config.features[key]).toEqual({ configured: false, enabled: false, missingKeys });
    expect(config.issues.map((issue) => issue.key)).toEqual(missingKeys);
    expect(selectAuthProviders({ config })).toEqual([]);
  });

  test.each([
    ["githubLogin", "FEATURE_GITHUB_LOGIN_ENABLED"],
    ["oidcLogin", "FEATURE_OIDC_LOGIN_ENABLED"],
  ] as const)("%s invalid deployment intent is diagnosed separately from readiness", (key, switchName) => {
    const config = resolveConfig({ environment: { ...PROVIDERS, [switchName]: "TRUE" } });
    expect(config.features[key]).toMatchObject({ configured: true, enabled: false });
    expect(config.issues).toEqual([{ key: switchName, reason: "invalid", message: "invalid_value" }]);
  });
});

const runtime = vi.hoisted(() => ({ overrides: [] as FeatureOverride[], failRead: false }));
vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(callback: T) => callback }));
vi.mock("../server", () => ({ getServerConfig: () => resolveConfig({ environment: PROVIDERS }) }));
vi.mock("../features/runtime", () => ({ getRuntimeFeatures: async () => {
  if (runtime.failRead) {
    throw new Error("feature_override_unavailable");
  }
  return selectRuntimeFeatures({ config: resolveConfig({ environment: PROVIDERS }), overrides: runtime.overrides });
} }));

beforeEach(() => {
  runtime.overrides = [];
  runtime.failRead = false;
});

test.each([
  ["googleLogin", "google"], ["githubLogin", "github"], ["oidcLogin", OIDC.OIDC_PROVIDER_ID],
] as const)("server provider metadata rechecks the live %s state", async (key, providerId) => {
  const { getConfiguredAuthProviders } = await import("../auth-providers");
  expect((await getConfiguredAuthProviders()).map((provider) => provider.id)).toContain(providerId);
  runtime.overrides = [{ key, overrideValue: false, revision: 1, updatedAt: "2026-11-03T00:00:00.000Z", updatedByUserId: "staff-fixture" }];
  expect((await getConfiguredAuthProviders()).map((provider) => provider.id)).not.toContain(providerId);
  runtime.overrides = [{ ...runtime.overrides[0], overrideValue: null, revision: 2 }];
  expect((await getConfiguredAuthProviders()).map((provider) => provider.id)).toContain(providerId);
});

test("provider metadata propagates unavailable operational state", async () => {
  const { getConfiguredAuthProviders } = await import("../auth-providers");
  runtime.failRead = true;
  await expect(getConfiguredAuthProviders()).rejects.toThrow("feature_override_unavailable");
});
