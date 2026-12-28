import { afterEach, describe, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(callback: T) => callback }));
const workerEnvironment = vi.hoisted<Record<string, unknown>>(() => ({}));
vi.mock("cloudflare:workers", () => ({ env: workerEnvironment }));

import { getConfigDiagnostics, getServerConfig } from "../server.ts";

afterEach(() => {
  vi.unstubAllEnvs();
  for (const name of Object.keys(workerEnvironment)) {
    delete workerEnvironment[name];
  }
});

describe("runtime configuration source", () => {
  test("worker string scalars override process values without returning capability bindings", () => {
    vi.stubEnv("EMAIL_FROM", "process@example.com");
    vi.stubEnv("CLOUDFLARE_ACCOUNT_ID", "process-account");
    workerEnvironment.EMAIL_FROM = "worker@example.com";
    workerEnvironment.CLOUDFLARE_ACCOUNT_ID = "worker-account";
    workerEnvironment.STRIPE_PRICE_FORKED = "price_from_worker";
    workerEnvironment.D1_DB = { privateBinding: "private-binding-sentinel" };
    const config = getServerConfig();
    expect(config.email.from).toBe("worker@example.com");
    expect(config.cloudflare.accountId).toBe("worker-account");
    expect(config.billing.prices.STRIPE_PRICE_FORKED).toBe("price_from_worker");
    expect(JSON.stringify(config)).not.toContain("private-binding-sentinel");
  });

  test("missing credentials are not indefinitely retained between calls outside React request caching", () => {
    vi.stubEnv("GOOGLE_CLIENT_ID", "");
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "");
    expect(getServerConfig().features.googleLogin.configured).toBe(false);
    workerEnvironment.GOOGLE_CLIENT_ID = "late-google-id";
    workerEnvironment.GOOGLE_CLIENT_SECRET = "late-private-google-secret";
    expect(getServerConfig().features.googleLogin.configured).toBe(true);
    expect(JSON.stringify(getConfigDiagnostics())).not.toContain("late-private-google-secret");
  });

  test("blank Worker values intentionally override stale process values", () => {
    vi.stubEnv("GOOGLE_CLIENT_SECRET", "stale-secret");
    workerEnvironment.GOOGLE_CLIENT_SECRET = " ";
    expect(getServerConfig().google.clientSecret).toBeUndefined();
  });

  test("non-string bindings do not become scalar configuration", () => {
    vi.stubEnv("EMAIL_REPLY_TO", "process-reply@example.com");
    workerEnvironment.EMAIL_REPLY_TO = { secret: "binding-sentinel" };
    expect(getServerConfig().email.replyTo).toBe("process-reply@example.com");
    workerEnvironment.APP_TEST_MODE = "true";
    expect(getServerConfig().testMode).toBe(true);
  });
});
