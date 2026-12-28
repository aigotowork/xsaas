/** @aiPurpose Route native catalog interactions through the single consent-controlled browser collector. */
import type { AnalyticsEvent, AnalyticsPolicy } from "../contracts";

let reporter: ((input: BrowserItemReport) => boolean) | undefined;
const readyListeners = new Set<() => void>();

/**
 * @aiPurpose Connect the root collector without installing another tag or retaining interaction history.
 * @aiUsage Mount once with the collector and disconnect on cleanup; unavailable reports are dropped.
 */
export function connectBrowserAnalyticsReporter(nextReporter: (input: BrowserItemReport) => boolean) {
  reporter = nextReporter;
  return () => {
    if (reporter === nextReporter) {
      reporter = undefined;
    }
  };
}

/**
 * @aiPurpose Report a trusted public catalog observation through the collector's current consent and route policy.
 * @aiUsage True means handed to the local tag command queue, never observed in Google Analytics.
 */
export function reportBrowserItem(input: BrowserItemReport): boolean {
  return reporter?.(input) ?? false;
}

/**
 * @aiPurpose Recheck currently visible offers when the consented collector becomes locally available.
 * @aiUsage Subscribe with a current-visibility check, not a buffered event; unsubscribe when its element unmounts.
 */
export function subscribeBrowserAnalyticsReady(listener: () => void) {
  readyListeners.add(listener);
  return () => {
    readyListeners.delete(listener);
  };
}

/**
 * @aiPurpose Notify observers after the root collector has reconciled its grant, safe page and local tag readiness.
 * @aiUsage Only the collector calls this; observers still pass every report through its fresh consent gate.
 */
export function notifyBrowserAnalyticsReady() {
  for (const listener of readyListeners) {
    listener();
  }
}

export interface BrowserAnalyticsItem {
  params: AnalyticsEvent<"view_item_list">["params"];
  currencyMinorUnits: AnalyticsPolicy["currencyMinorUnits"];
}

export interface BrowserItemReport {
  name: "view_item_list" | "select_item";
  item: BrowserAnalyticsItem;
}
