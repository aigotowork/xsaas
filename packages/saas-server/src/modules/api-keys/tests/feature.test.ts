import { beforeEach, expect, test, vi } from "vitest";

const runtime = vi.hoisted(() => vi.fn());
vi.mock("server-only", () => ({}));

import { createApiKeyFeaturePolicy } from "../feature";
const { areApiKeysEnabled, requireApiKeysEnabled } = createApiKeyFeaturePolicy({ readEnabled: async () => (await runtime()).apiKeys.enabled });

beforeEach(() => {
  runtime.mockReset().mockResolvedValue({ apiKeys: { enabled: true } });
});

test("feature admission follows current runtime intent", async () => {
  await expect(requireApiKeysEnabled()).resolves.toBeUndefined();
  runtime.mockResolvedValue({ apiKeys: { enabled: false } });
  expect(await areApiKeysEnabled()).toBe(false);
  await expect(requireApiKeysEnabled()).rejects.toMatchObject({
    code: "PRECONDITION_FAILED", messageKey: "Client.Settings.ApiKeys.errorFeatureDisabled",
  });
});

test("feature storage failure is a retryable service error with its internal cause", async () => {
  const cause = new Error("D1 unavailable");
  runtime.mockRejectedValue(cause);
  await expect(requireApiKeysEnabled()).rejects.toMatchObject({
    code: "SERVICE_UNAVAILABLE", messageKey: "Client.Settings.ApiKeys.errorFeatureUnavailable", cause,
  });
});
