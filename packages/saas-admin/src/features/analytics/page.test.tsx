/** @aiPurpose Pin the screen's native HTTP admission and restricted presentation boundary. */
import { beforeEach, expect, test, vi } from "vitest";
import type { AnalyticsDeliveryStatus } from "@xsaas/saas-server/modules/analytics/index.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { adminScreenInput } from "../../testing/screen-input.fixture";
import { renderAdmin } from "../../testing/render-admin.fixture";

const boundary = vi.hoisted(() => ({ read: vi.fn(), screen: vi.fn() }));
vi.mock("@xsaas/app/generated/browser/client.ts", () => ({ browserActionClient: { getAdminAnalyticsStatus: boundary.read } }));
vi.mock("./analytics-screen", () => ({ AnalyticsScreen: boundary.screen }));
import { loadScreen } from "./screen";

beforeEach(() => {
  vi.resetAllMocks();
  boundary.screen.mockReturnValue(null);
});

test("refused native reads do not render a stale analytics screen", async () => {
  const refusal = { code: "FORBIDDEN" };
  boundary.read.mockRejectedValue(refusal);
  await expect(loadScreen(adminScreenInput())).rejects.toBe(refusal);
  expect(boundary.screen).not.toHaveBeenCalled();
});

test("forwards cancellation and passes only safe native status branches to the screen", async () => {
  const status: AnalyticsDeliveryStatus = {
    configuration: { enabled: false, browserEnabled: false, serverEnabled: false, state: "off", missingKeys: [] },
    delivery: { available: false },
  };
  const resource: ExternalResource = {
    id: "fork-property", kind: "analytics", provider: "google", category: "analytics", areas: ["config", "seo"],
    configurationKeys: [], bindings: [], target: { name: null, accountId: null, mode: null },
    actions: [{ id: "reports", scope: "service", href: "https://analytics.google.com/analytics/web/", missingKeys: ["GOOGLE_ANALYTICS_PROPERTY_ID"] }],
  };
  boundary.read.mockResolvedValue({ status: { ...status, privateServerMetadata: "never-forward-this" }, resources: [resource] });
  const input = adminScreenInput();
  await renderAdmin({ children: await loadScreen(input), locale: input.locale });
  expect(boundary.read).toHaveBeenCalledExactlyOnceWith(undefined, { signal: input.signal });
  expect(boundary.screen.mock.calls[0][0]).toEqual({ configuration: status.configuration, delivery: status.delivery, resources: [resource] });
});
