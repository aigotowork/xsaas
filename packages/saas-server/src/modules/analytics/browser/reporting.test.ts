import { afterEach, expect, it, vi } from "vitest";
import { connectBrowserAnalyticsReporter, notifyBrowserAnalyticsReady, reportBrowserItem, subscribeBrowserAnalyticsReady, type BrowserItemReport } from "./reporting";

const cleanups: (() => void)[] = [];
const report: BrowserItemReport = {
  name: "view_item_list",
  item: { params: { currency: "USD", items: [{ item_id: "public-plan", item_name: "Public plan" }], item_list_id: "pricing", app_locale: "en" }, currencyMinorUnits: { USD: 2 } },
};

afterEach(() => {
  for (const cleanup of cleanups.splice(0)) {
    cleanup();
  }
});

it("drops unavailable reports without replaying them when a collector connects", () => {
  expect(reportBrowserItem(report)).toBe(false);
  const reporter = vi.fn(() => true);
  cleanups.push(connectBrowserAnalyticsReporter(reporter));
  expect(reporter).not.toHaveBeenCalled();
  expect(reportBrowserItem(report)).toBe(true);
  expect(reporter).toHaveBeenCalledExactlyOnceWith(report);
});

it("does not disconnect a newer collector when an older effect cleans up", () => {
  const first = vi.fn(() => true);
  const second = vi.fn(() => false);
  const disconnectFirst = connectBrowserAnalyticsReporter(first);
  const disconnectSecond = connectBrowserAnalyticsReporter(second);
  cleanups.push(disconnectFirst, disconnectSecond);
  disconnectFirst();
  expect(reportBrowserItem(report)).toBe(false);
  expect(first).not.toHaveBeenCalled();
  expect(second).toHaveBeenCalledExactlyOnceWith(report);
  disconnectSecond();
  reportBrowserItem(report);
  expect(second).toHaveBeenCalledOnce();
});

it("notifies only current ready observers without retaining reports or ready history", () => {
  notifyBrowserAnalyticsReady();
  const ready = vi.fn();
  const unsubscribe = subscribeBrowserAnalyticsReady(ready);
  cleanups.push(unsubscribe);
  expect(ready).not.toHaveBeenCalled();
  notifyBrowserAnalyticsReady();
  expect(ready).toHaveBeenCalledOnce();
  unsubscribe();
  notifyBrowserAnalyticsReady();
  expect(ready).toHaveBeenCalledOnce();
});
