import { afterEach, beforeEach, expect, test, vi } from "vitest";

import { resolveConfig } from "@xsaas/app/config/resolve.ts";

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(callback: T) => callback }));
const mocks = vi.hoisted(() => ({ getServerConfig: vi.fn(), getStripe: vi.fn(), retrieve: vi.fn() }));
vi.mock("@xsaas/app/config/server.ts", () => ({ getServerConfig: mocks.getServerConfig }));
vi.mock("@xsaas/saas-server/composition/billing/application.ts", () => ({ requireApplicationBilling: () => ({ getProvider: mocks.getStripe }) }));

import { getExternalResources, getExternalResourcesWithStripeIdentity } from "../external-resources";

beforeEach(() => {
  vi.clearAllMocks();
  mocks.getServerConfig.mockReturnValue(resolveConfig({ environment: {} }));
  mocks.getStripe.mockResolvedValue({ accounts: { retrieve: mocks.retrieve } });
  mocks.retrieve.mockResolvedValue({ id: "acct_Credential", email: "private-account-canary" });
  vi.stubGlobal("__EXTERNAL_RESOURCE_METADATA__", {
    workerName: "custom-worker", databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false,
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("projects resource identities without exposing credentials or capability bindings", () => {
  const config = resolveConfig({ environment: {
    CLOUDFLARE_ACCOUNT_ID: "a".repeat(32),
    CLOUDFLARE_API_TOKEN: "private-cloudflare-canary",
    GOOGLE_CLIENT_SECRET: "private-google-canary",
    STRIPE_SECRET_KEY: "sk_test_private_canary",
    STRIPE_WEBHOOK_SECRET: "whsec_private_canary",
    GITHUB_TOKEN: "private-github-canary",
    GOOGLE_ANALYTICS_PROPERTY_ID: "123456789",
    GITHUB_REPOSITORY: "custom-owner/custom-product",
  } });
  mocks.getServerConfig.mockReturnValue(config);
  vi.stubGlobal("__EXTERNAL_RESOURCE_METADATA__", {
    workerName: "custom-worker", databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false,
  });
  const resources = getExternalResources();
  const payload = JSON.stringify(resources);
  expect(payload).toContain("custom-worker");
  expect(payload).toContain("custom-owner/custom-product");
  expect(payload).toContain("123456789");
  expect(payload).not.toContain("canary");
  expect(payload).not.toContain("secretKey");
  expect(payload).not.toContain("apiToken");
  expect(mocks.getServerConfig).toHaveBeenCalledOnce();
  expect(mocks.getStripe).not.toHaveBeenCalled();
});

test("identifies the credential account using a bounded read and exposes only safe identity", async () => {
  mocks.getServerConfig.mockReturnValue(resolveConfig({ environment: { STRIPE_SECRET_KEY: "sk_test_private_canary" } }));
  const resources = await getExternalResourcesWithStripeIdentity();
  const stripe = resources.find((resource) => resource.kind === "stripe");
  expect(stripe?.target).toEqual({ name: "acct_Credential", accountId: "acct_Credential", mode: "test" });
  expect(stripe?.stripeIdentity).toMatchObject({ source: "credentials", configuredAccountId: null, conflict: false });
  expect(stripe?.actions.every((action) => action.href.includes("/acct_Credential/test") && action.missingKeys.length === 0)).toBe(true);
  expect(mocks.retrieve).toHaveBeenCalledOnce();
  const [id, params, options] = mocks.retrieve.mock.calls[0];
  expect(id).toBeNull();
  expect(params).toEqual({});
  expect(options.maxNetworkRetries).toBe(0);
  expect(options.timeout).toBeGreaterThan(0);
  expect(options.timeout).toBeLessThanOrEqual(2000);
  expect(JSON.stringify(resources)).not.toContain("canary");
});

test.each([undefined, "acct_Configured"])("provider failure keeps the directory and honest fallback for %s", async (accountId) => {
  mocks.getServerConfig.mockReturnValue(resolveConfig({ environment: {
    STRIPE_SECRET_KEY: "sk_test_private_canary", STRIPE_ACCOUNT_ID: accountId,
  } }));
  mocks.retrieve.mockRejectedValue(new Error("private-provider-canary"));
  const resources = await getExternalResourcesWithStripeIdentity();
  expect(resources.some((resource) => resource.kind === "worker")).toBe(true);
  const stripe = resources.find((resource) => resource.kind === "stripe");
  expect(stripe?.target.accountId).toBe(accountId ?? null);
  expect(stripe?.stripeIdentity?.source).toBe("configuration");
  expect(stripe?.actions[0].missingKeys).toEqual(accountId ? [] : ["STRIPE_ACCOUNT_ID"]);
  expect(JSON.stringify(resources)).not.toContain("canary");
});

test("skips provider discovery without a secret and handles unavailable client initialization", async () => {
  expect(await getExternalResourcesWithStripeIdentity()).toEqual(getExternalResources());
  expect(mocks.getStripe).not.toHaveBeenCalled();
  mocks.getServerConfig.mockReturnValue(resolveConfig({ environment: { STRIPE_SECRET_KEY: "sk_test_private_canary" } }));
  mocks.getStripe.mockRejectedValue(new Error("private-initialization-canary"));
  expect(await getExternalResourcesWithStripeIdentity()).toEqual(getExternalResources());
});
