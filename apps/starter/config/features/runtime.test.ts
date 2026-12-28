/** @aiPurpose Verify runtime read failure and fresh deployment/override selection across requests. */
import { beforeEach, expect, test, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("react", () => ({ cache: <T>(callback: T) => callback }));
const fixtures = vi.hoisted(() => ({ read: vi.fn(), config: vi.fn() }));
vi.mock("./store", () => ({ readFeatureOverrides: fixtures.read }));
vi.mock("../server", () => ({ getServerConfig: fixtures.config }));

import { resolveConfig } from "../resolve";
import { getRuntimeFeatures } from "./runtime";

beforeEach(() => {
  fixtures.read.mockReset().mockResolvedValue([]);
  fixtures.config.mockReturnValue(resolveConfig({ environment: {
    GOOGLE_CLIENT_ID: "configured-client", GOOGLE_CLIENT_SECRET: "private-secret",
  } }));
});

test("each new request reads durable overrides instead of retaining resolved state", async () => {
  expect((await getRuntimeFeatures()).googleLogin.enabled).toBe(true);
  fixtures.read.mockResolvedValue([{
    key: "googleLogin", overrideValue: false, revision: 1,
    updatedAt: "2026-01-01T00:00:00.000Z", updatedByUserId: "admin-fixture",
  }]);
  expect((await getRuntimeFeatures()).googleLogin).toMatchObject({ enabled: false, revision: 1 });
  expect(fixtures.read).toHaveBeenCalledTimes(2);
});

test("a failed override read never restores an enabled deployment default", async () => {
  fixtures.read.mockRejectedValue(new Error("feature_override_unavailable"));
  await expect(getRuntimeFeatures()).rejects.toThrow("feature_override_unavailable");
});
