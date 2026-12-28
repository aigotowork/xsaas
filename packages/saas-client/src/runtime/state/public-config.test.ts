/** @aiPurpose Verify tab-local public config freshness, request sharing and obsolete-response rejection. */
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";

import { publicConfigFixture } from "@xsaas/saas-client/runtime/public-config.fixture.ts";
import { getPublicAuthFeatureState, PUBLIC_CONFIG_FRESHNESS_MS, refreshPublicConfig, usePublicConfigStore } from "./public-config";

const initialState = usePublicConfigStore.getInitialState();

describe("public config state", () => {
  beforeEach(() => {
    vi.stubGlobal("location", { origin: "https://browser.example.test" });
    vi.spyOn(Date, "now").mockReturnValue(1_000_000);
  });

  afterEach(() => {
    usePublicConfigStore.getState().setPublicConfig(publicConfigFixture);
    usePublicConfigStore.setState(initialState, true);
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  test("coalesces navigation and tab-return reads and reuses fresh data", async () => {
    const response = Promise.withResolvers<Response>();
    const fetchMock = vi.fn(() => response.promise);
    vi.stubGlobal("fetch", fetchMock);
    const first = refreshPublicConfig();
    const second = refreshPublicConfig();
    response.resolve(Response.json(publicConfigFixture));
    await Promise.all([first, second]);
    await refreshPublicConfig();

    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock).toHaveBeenCalledWith(
      expect.objectContaining({ method: "GET", url: `${globalThis.location.origin}/api/public-config` }),
      expect.objectContaining({ cache: "no-store", credentials: "same-origin" }),
    );
    expect(usePublicConfigStore.getState()).toMatchObject({ publicConfig: publicConfigFixture, lastFetchedAt: Date.now() });

    vi.mocked(Date.now).mockReturnValue(1_000_000 + PUBLIC_CONFIG_FRESHNESS_MS);
    await refreshPublicConfig();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  test("retains expired data after failure and retries on the next event", async () => {
    usePublicConfigStore.getState().setPublicConfig(publicConfigFixture);
    const lastFetchedAt = usePublicConfigStore.getState().lastFetchedAt;
    vi.mocked(Date.now).mockReturnValue(1_000_000 + PUBLIC_CONFIG_FRESHNESS_MS);
    const fetchMock = vi.fn().mockRejectedValueOnce(new TypeError("Network unavailable"))
      .mockImplementationOnce(async () => Response.json({ ...publicConfigFixture, isBillingEnabled: true }));
    vi.stubGlobal("fetch", fetchMock);

    await refreshPublicConfig();
    expect(usePublicConfigStore.getState()).toMatchObject({ publicConfig: publicConfigFixture, lastFetchedAt });
    await refreshPublicConfig();
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(usePublicConfigStore.getState().publicConfig?.isBillingEnabled).toBe(true);
  });

  test("retries a failed first read and handles a backwards clock without indefinite freshness", async () => {
    const fetchMock = vi.fn().mockImplementationOnce(async () => Response.json({}, { status: 503 }))
      .mockImplementation(async () => Response.json(publicConfigFixture));
    vi.stubGlobal("fetch", fetchMock);
    await refreshPublicConfig();
    expect(usePublicConfigStore.getState().publicConfig).toBeNull();
    await refreshPublicConfig();
    vi.mocked(Date.now).mockReturnValue(999_999);
    await refreshPublicConfig();
    expect(fetchMock).toHaveBeenCalledTimes(3);
  });

  test("explicit replacement aborts transport and rejects a late response", async () => {
    const response = Promise.withResolvers<Response>();
    const started = Promise.withResolvers<AbortSignal>();
    vi.stubGlobal("fetch", vi.fn((request: Request, init?: RequestInit) => {
      started.resolve(init?.signal ?? request.signal);
      return response.promise;
    }));
    const read = refreshPublicConfig();
    const signal = await started.promise;
    const replacement = { ...publicConfigFixture, isBillingEnabled: true };
    usePublicConfigStore.getState().setPublicConfig(replacement);
    expect(signal.aborted).toBe(true);
    response.resolve(Response.json(publicConfigFixture));
    await read;
    expect(usePublicConfigStore.getState().publicConfig).toBe(replacement);
  });

  test("separates loading state from boolean feature flags", () => {
    expect(getPublicAuthFeatureState(null)).toEqual({
      isLoaded: false,
      isGoogleSSOEnabled: false,
      isTurnstileEnabled: false,
      turnstileSiteKey: null,
    });

    expect(getPublicAuthFeatureState({
      authProviders: [{ id: "google", name: "Google", type: "social" }],
      isGoogleSSOEnabled: true,
      isTurnstileEnabled: true,
      turnstileSiteKey: "site-key",
      isBillingEnabled: false,
      isBillingCheckoutEnabled: false,
      stripePublishableKey: null,
      analytics: { enabled: false, state: "off", measurementId: null },
    })).toEqual({
      isLoaded: true,
      isGoogleSSOEnabled: true,
      isTurnstileEnabled: true,
      turnstileSiteKey: "site-key",
    });
  });
});
