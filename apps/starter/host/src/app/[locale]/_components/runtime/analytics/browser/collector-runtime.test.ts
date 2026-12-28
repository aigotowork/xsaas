/** @aiPurpose Verify consent and account races across the browser collector's real orchestration. */
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { BrowserAnalyticsItem } from "@xsaas/saas-server/modules/analytics/browser/index.ts";
import { createBrowserCollector } from "./collector-runtime";

const runtime = vi.hoisted(() => ({
  enabled: true, ready: false, measurementId: "G-TEST123456", account: null as string | null,
  consent: { status: "unknown", revision: null as string | null },
  onReady: undefined as (() => void) | undefined,
  contextCallbacks: [] as ((context: { clientId: string; sessionId: string }) => void)[],
  install: vi.fn(), pause: vi.fn(), stop: vi.fn(), send: vi.fn(), clear: vi.fn(),
  sync: vi.fn(async (__input: { contextToken: string; clientId: string; sessionId?: string; consentRevision: string }) => ({ data: { contextId: "context-fixture" } })),
  revoke: vi.fn(async () => ({ data: { revoked: true } })),
}));

vi.mock("@xsaas/app/config/constants.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/app/config/constants.ts")>(),
  SITE_URL: "https://example.test",
}));
vi.mock("@xsaas/saas-vinext/i18n/navigation.ts", () => ({
  getPathname: ({ href, locale }: { href: string; locale: string }) => locale === "en" ? href : `/${locale}${href}`,
}));
vi.mock("@xsaas/saas-server/modules/analytics/consent/index.ts", async (importOriginal) => ({
  ...await importOriginal<typeof import("@xsaas/saas-server/modules/analytics/consent/index.ts")>(),
  getAnalyticsConsentSnapshot: () => runtime.consent,
}));
vi.mock("@xsaas/saas-client/runtime/state/public-config.ts", () => ({
  usePublicConfigStore: { getState: () => ({ publicConfig: { analytics: { enabled: runtime.enabled, measurementId: runtime.measurementId } } }) },
}));
vi.mock("@xsaas/saas-client/runtime/state/session.ts", () => ({
  useSessionStore: { getState: () => ({ session: runtime.account ? { userId: runtime.account } : null }) },
}));
vi.mock("@xsaas/app/generated/actions/analytics-context.ts", () => ({
  syncAnalyticsContextAction: runtime.sync,
  revokeAnalyticsContextAction: runtime.revoke,
}));
vi.mock("./google-tag", () => ({
  clearBrowserTagCookies: runtime.clear,
  createBrowserTag: (input: { onReady: () => void }) => {
    runtime.install(input);
    runtime.onReady = input.onReady;
    return {
      isReady: () => runtime.ready,
      setPage: vi.fn(), pause: runtime.pause, stop: runtime.stop, send: runtime.send,
      readContext: (callback: (context: { clientId: string; sessionId: string }) => void) => {
        runtime.contextCallbacks.push(callback);
      },
    };
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  runtime.enabled = true;
  runtime.measurementId = "G-TEST123456";
  runtime.ready = false;
  runtime.account = null;
  runtime.consent = { status: "unknown", revision: null };
  runtime.onReady = undefined;
  runtime.contextCallbacks = [];
  vi.stubGlobal("document", { referrer: "https://www.google.com/search?q=private", visibilityState: "visible" });
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("unknown or disabled collection never installs a tag or synchronizes attribution", () => {
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  expect(runtime.install).not.toHaveBeenCalled();
  expect(runtime.sync).not.toHaveBeenCalled();
  expect(runtime.revoke).toHaveBeenCalledWith({});
  runtime.consent = { status: "granted", revision: "grant_1" };
  runtime.enabled = false;
  collector.reconcile();
  expect(runtime.install).not.toHaveBeenCalled();
  expect(runtime.send).not.toHaveBeenCalled();
});

test("approved navigation buffered during tag loading sends each committed page once", () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  collector.setRoute({ pathname: "/pricing", locale: "en" });
  collector.setRoute({ pathname: "/pricing", locale: "en" });
  expect(runtime.install).toHaveBeenCalledTimes(1);
  expect(runtime.send).not.toHaveBeenCalled();
  makeReady();
  expect(runtime.send.mock.calls.map(([input]) => input.event.params.page_location)).toEqual([
    "https://example.test/", "https://example.test/pricing",
  ]);
  collector.reconcile();
  expect(runtime.send).toHaveBeenCalledTimes(2);
  collector.setRoute({ pathname: "/", locale: "en" });
  expect(runtime.send).toHaveBeenCalledTimes(3);
});

test("withdrawal discards buffered pages and a late tag callback cannot synchronize old consent", () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  makeReady();
  const callback = runtime.contextCallbacks[0];
  runtime.consent = { status: "denied", revision: "deny_2" };
  collector.reconcile();
  callback({ clientId: "1234.5678", sessionId: "1730000000" });
  expect(runtime.sync).not.toHaveBeenCalled();
  expect(runtime.stop).toHaveBeenCalledTimes(1);
  expect(runtime.revoke).toHaveBeenCalledWith({ contextToken: expect.any(String) });
});

test("private or unsupported routes pause the existing tag without reporting raw identifiers", () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  makeReady();
  collector.setRoute({ pathname: "/admin/users/private-user-id", locale: "en" });
  expect(runtime.pause).toHaveBeenCalledTimes(1);
  expect(runtime.send).toHaveBeenCalledTimes(1);
  expect(JSON.stringify(runtime.send.mock.calls)).not.toContain("private-user-id");
});

test("anonymous authentication reuses its capability and does not duplicate the page view", async () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  makeReady();
  runtime.contextCallbacks[0]({ clientId: "1234.5678", sessionId: "1730000000" });
  await vi.waitFor(() => expect(runtime.sync).toHaveBeenCalledTimes(1));
  const firstToken = runtime.sync.mock.calls[0][0].contextToken;
  runtime.account = "signed-in-account";
  collector.reconcile();
  runtime.contextCallbacks[1]({ clientId: "1234.5678", sessionId: "1730000000" });
  await vi.waitFor(() => expect(runtime.sync).toHaveBeenCalledTimes(2));
  expect(runtime.sync.mock.calls[1][0].contextToken).toBe(firstToken);
  expect(runtime.revoke).not.toHaveBeenCalled();
  expect(runtime.send).toHaveBeenCalledTimes(1);
});

test("switching accounts revokes the old capability and late callbacks cannot adopt it", async () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  runtime.account = "first-account";
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/", locale: "en" });
  makeReady();
  const firstCallback = runtime.contextCallbacks[0];
  firstCallback({ clientId: "1234.5678", sessionId: "1730000000" });
  await vi.waitFor(() => expect(runtime.sync).toHaveBeenCalledTimes(1));
  const token = runtime.sync.mock.calls[0][0].contextToken;
  runtime.account = "second-account";
  collector.reconcile();
  expect(runtime.revoke).toHaveBeenCalledWith({ contextToken: token });
  firstCallback({ clientId: "old.1234", sessionId: "1730000000" });
  expect(runtime.sync).toHaveBeenCalledTimes(1);
  runtime.contextCallbacks[1]({ clientId: "1234.5678", sessionId: "1730000000" });
  await vi.waitFor(() => expect(runtime.sync).toHaveBeenCalledTimes(2));
  expect(runtime.sync.mock.calls[1][0].contextToken).not.toBe(token);
  expect(runtime.send).toHaveBeenCalledTimes(1);
});

function makeReady() {
  runtime.ready = true;
  runtime.onReady?.();
}

const pricingItem: BrowserAnalyticsItem = {
  params: { currency: "USD", items: [{ item_id: "public-plan", item_name: "Public plan", price: 20, quantity: 1 }], item_list_id: "pricing", app_locale: "en" },
  currencyMinorUnits: { USD: 2 },
};

test.each(["view_item_list", "select_item"] as const)("accepts %s only through the current ready pricing visit", (name) => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/pricing", locale: "en" });
  expect(collector.reportItem({ name, item: pricingItem })).toBe(false);
  makeReady();
  runtime.send.mockClear();
  expect(collector.reportItem({ name, item: pricingItem })).toBe(true);
  expect(runtime.send).toHaveBeenCalledOnce();
  expect(runtime.send).toHaveBeenCalledWith({
    event: { name, params: pricingItem.params },
    visit: { page: { location: "https://example.test/pricing", title: "Pricing", type: "pricing" }, referrer: "https://www.google.com" },
  });
});

test.each(["consent", "revision", "enabled", "measurement", "route", "locale", "visibility", "ready", "stopped"] as const)("refuses an item after the %s gate changes without buffering it", (gate) => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/pricing", locale: "en" });
  makeReady();
  let item = pricingItem;
  switch (gate) {
    case "consent": {
      runtime.consent = { status: "denied", revision: "deny_2" };
      break;
    }
    case "revision": {
      runtime.consent = { status: "granted", revision: "grant_2" };
      break;
    }
    case "enabled": {
      runtime.enabled = false;
      break;
    }
    case "measurement": {
      runtime.measurementId = "G-CHANGED123";
      break;
    }
    case "route": {
      collector.setRoute({ pathname: "/", locale: "en" });
      break;
    }
    case "locale": {
      item = { ...pricingItem, params: { ...pricingItem.params, app_locale: "es" } };
      break;
    }
    case "visibility": {
      vi.stubGlobal("document", { referrer: "", visibilityState: "hidden" });
      break;
    }
    case "ready": {
      runtime.ready = false;
      break;
    }
    case "stopped": {
      collector.stop();
      break;
    }
  }
  runtime.send.mockClear();
  expect(collector.reportItem({ name: "view_item_list", item })).toBe(false);
  expect(runtime.send).not.toHaveBeenCalled();
  if (gate === "ready") {
    makeReady();
    expect(runtime.send).not.toHaveBeenCalled();
  }
});

test("revalidates item currency and fields before accepting a local tag command", () => {
  runtime.consent = { status: "granted", revision: "grant_1" };
  const collector = createBrowserCollector();
  collector.setRoute({ pathname: "/pricing", locale: "en" });
  makeReady();
  runtime.send.mockClear();
  expect(collector.reportItem({ name: "view_item_list", item: { ...pricingItem, currencyMinorUnits: {} } })).toBe(false);
  expect(collector.reportItem({ name: "select_item", item: { ...pricingItem, params: { ...pricingItem.params, items: [] } } })).toBe(false);
  expect(runtime.send).not.toHaveBeenCalled();
});
