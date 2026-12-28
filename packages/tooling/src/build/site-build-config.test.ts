import { afterEach, describe, expect, test, vi } from "vitest";

const inputs = vi.hoisted(() => ({ configured: undefined as string | undefined, local: {} as Record<string, string> }));

vi.mock("../utils/parse-wrangler.mjs", () => ({
  parseWranglerConfig: () => ({ vars: { FEATURE_CMS_ENABLED: inputs.configured } }),
}));
vi.mock("vite", () => ({ loadEnv: () => inputs.local }));

import { readSiteBuildConfig } from "./site-build-config";

afterEach(() => {
  inputs.configured = undefined;
  inputs.local = {};
  vi.unstubAllEnvs();
});

describe("site build capability", () => {
  test("defaults on for existing deployments and closes on invalid deployment input", () => {
    vi.stubEnv("FEATURE_CMS_ENABLED", undefined);
    vi.stubEnv("FEATURE_SEO_INDEXING_ENABLED", undefined);
    expect(readSiteBuildConfig({ mode: "production" })).toEqual({ cmsEnabled: true, seoIndexingEnabled: false });
    inputs.configured = "false";
    expect(readSiteBuildConfig({ mode: "production" }).cmsEnabled).toBe(false);
    inputs.configured = "invalid";
    expect(readSiteBuildConfig({ mode: "production" }).cmsEnabled).toBe(false);
  });

  test("local and explicit build input override deployed vars for the same snapshot", () => {
    vi.stubEnv("FEATURE_CMS_ENABLED", undefined);
    inputs.configured = "true";
    inputs.local = { FEATURE_CMS_ENABLED: "false" };
    expect(readSiteBuildConfig({ mode: "development" }).cmsEnabled).toBe(false);
    vi.stubEnv("FEATURE_CMS_ENABLED", "true");
    expect(readSiteBuildConfig({ mode: "production" }).cmsEnabled).toBe(true);
    vi.stubEnv("FEATURE_SEO_INDEXING_ENABLED", "true");
    expect(readSiteBuildConfig({ mode: "production" }).seoIndexingEnabled).toBe(true);
    vi.stubEnv("FEATURE_SEO_INDEXING_ENABLED", "invalid");
    expect(readSiteBuildConfig({ mode: "production" }).seoIndexingEnabled).toBe(false);
  });
});
