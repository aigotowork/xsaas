/** @aiPurpose Pin native catalog discovery, explicit selection and exact clipboard request semantics. */
import { describe, expect, test } from "vitest";
import { LOCALES } from "@xsaas/app/config/i18n/config.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { ANALYTICS_SCENARIOS, type AnalyticsScenario, ANALYTICS_EVENTS, ANALYTICS_EVENT_NAMES } from "@xsaas/saas-server/modules/analytics/index.ts";

import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { filterAnalyticsEvents, filterAnalyticsScenarios, selectAnalyticsScenario, selectScenarioResources, serializeAnalyticsQuery, serializeExploreRecipe } from "./presentation";

const scenarios: readonly AnalyticsScenario[] = ANALYTICS_SCENARIOS;

describe("scenario discovery", () => {
  test("retains native business ordering and filters machine fields as well as localized questions", () => {
    expect(filterAnalyticsScenarios({ query: "", category: null, text: () => "" })).toEqual(scenarios);
    const native = scenarios.find((scenario) => scenario.queries.length > 0)!;
    const queryId = native.queries[0].id;
    expect(filterAnalyticsScenarios({ query: queryId.toUpperCase(), category: native.category, text: () => "" })).toContain(native);
    const field = native.explore.dimensions[0];
    expect(filterAnalyticsScenarios({ query: field, category: native.category, text: () => "" })).toContain(native);
    expect(filterAnalyticsScenarios({ query: "local discovery phrase", category: null, text: (scenario) => scenario.id === native.id ? "LOCAL discovery phrase" : "" })).toEqual([native]);
  });

  test("invalid or filtered selection remains explicit instead of showing a different analysis", () => {
    expect(selectAnalyticsScenario({ id: null, scenarios })).toBe(scenarios[0]);
    expect(selectAnalyticsScenario({ id: scenarios[0].id, scenarios })).toBe(scenarios[0]);
    expect(selectAnalyticsScenario({ id: "unregistered-scene", scenarios })).toBeNull();
    expect(selectAnalyticsScenario({ id: scenarios[0].id, scenarios: scenarios.slice(1) })).toBeNull();
    expect(selectAnalyticsScenario({ id: null, scenarios: [] })).toBeNull();
  });

  test("clipboard bodies preserve complete native filters, pagination and date ranges without mutation", () => {
    for (const scenario of scenarios) {
      for (const query of scenario.queries) {
        const before = structuredClone(query.request);
        const copied = JSON.parse(serializeAnalyticsQuery(query.request));
        expect(copied).toEqual(before);
        expect(query.request).toEqual(before);
        expect(copied.dimensionFilter).toEqual(query.request.dimensionFilter);
        expect(copied).not.toHaveProperty("authorization");
        expect(copied).not.toHaveProperty("apiSecret");
      }
    }
    const steps = [{ label: "Population", value: "Observed users" }, { label: "Within", value: "7 days after the previous step" }];
    expect(serializeExploreRecipe(steps)).toBe("Population\nObserved users\n\nWithin\n7 days after the previous step");
  });

  test("native scenario property actions retain service fallback and exclude unsupported destinations", () => {
    const scenario = scenarios.find((entry) => entry.propertyAction)!;
    const resource: ExternalResource = {
      id: "configured-fork", kind: "analytics", provider: "google", category: "analytics", areas: ["config"], configurationKeys: [], bindings: [],
      target: { name: null, accountId: null, mode: null }, actions: [
        { id: "reports", href: "https://analytics.google.com/analytics/web/", scope: "service", missingKeys: ["GOOGLE_ANALYTICS_PROPERTY_ID"] },
        { id: "settings", href: "https://analytics.google.com/", scope: "service", missingKeys: [] },
      ],
    };
    expect(selectScenarioResources({ scenario, resources: [resource] })).toEqual([{ ...resource, actions: [resource.actions[0]] }]);
    expect(selectScenarioResources({ scenario: scenarios.find((entry) => !entry.propertyAction)!, resources: [resource] })).toEqual([]);
    expect(selectScenarioResources({ scenario: null, resources: [resource] })).toEqual([]);
  });
});

test.each(LOCALES)("%s covers every native scene, query and event without changing machine definitions", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
  expect(Object.keys(copy.scenarios).sort()).toEqual(scenarios.map(({ id }) => id).sort());
  expect(Object.keys(copy.eventFacts).sort()).toEqual([...ANALYTICS_EVENT_NAMES].sort());
  for (const scenario of scenarios) {
    const translated = copy.scenarios[scenario.id];
    expect(translated.title).not.toBe("");
    expect(translated.denominator).not.toBe("");
    expect(translated.fallback).not.toBe("");
    expect(translated.steps.split("\n")).toHaveLength(scenario.explore.steps.length);
    if (scenario.queries.length > 0) {
      expect(translated.queryQuestions.split("\n").filter(Boolean)).toHaveLength(scenario.queries.length);
      if (locale === "en") {
        expect(translated.queryQuestions.split("\n").filter(Boolean)).toEqual(scenario.queries.map((query) => query.question));
      }
    } else {
      expect(translated.queryQuestions.trim()).not.toBe("");
    }
    expect(translated.limits.split("\n")).toHaveLength(scenario.limits.length - (scenario.propertyAction ? 1 : 0));
    if (locale === "en") {
      expect(translated.title).toEqual(scenario.title);
      expect(translated.question).toEqual(scenario.question);
      expect(translated.steps.split("\n")).toEqual(scenario.explore.steps);
      expect(translated.denominator).toEqual(scenario.denominator);
      expect(translated.limits.split("\n")).toEqual(scenario.limits.slice(scenario.propertyAction ? 1 : 0));
      expect(translated.fallback).toEqual(scenario.fallback.question);
      if (scenario.propertyAction) {
        expect(copy.observationLimit).toBe(scenario.limits[0]);
      }
      for (const query of scenario.queries) {
        expect(copy.queryLimits.split("\n")).toEqual(query.limitations);
      }
    }
  }
  if (locale === "en") {
    for (const name of ANALYTICS_EVENT_NAMES) {
      expect(copy.eventFacts[name]).toBe(ANALYTICS_EVENTS[name].fact);
    }
  }
});

test("event discovery combines classification, source and wiring with localized text and native paths", () => {
  expect(filterAnalyticsEvents({ query: "", category: "commerce", source: "browser", wiring: "wired", text: () => "" })).toEqual(["view_item_list", "select_item"]);
  expect(filterAnalyticsEvents({ query: "", category: null, source: null, wiring: "product_extension", text: () => "" })).toEqual(["site_search", "view_item"]);
  expect(filterAnalyticsEvents({ query: "localized discovery", category: null, source: null, wiring: null, text: (name) => name === "site_search" ? "LOCALIZED discovery" : "" })).toEqual(["site_search"]);
  expect(filterAnalyticsEvents({ query: "pricing-analytics-card.tsx", category: "commerce", source: "browser", wiring: "wired", text: () => "" })).toEqual(["view_item_list", "select_item"]);
});
