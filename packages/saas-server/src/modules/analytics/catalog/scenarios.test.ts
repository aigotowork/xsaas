import { describe, expect, it } from "vitest";

import { ANALYTICS_CUSTOM_DIMENSIONS, ANALYTICS_EVENTS } from "./events";
import { ANALYTICS_SCENARIOS, getAnalyticsScenario, getAnalyticsScenarioCoverage, getAnalyticsQueryCoverage } from "./scenarios";

describe("single runtime scenario registry", () => {
  it("has unique stable scenario/query identities and meaningful fallback/denominator metadata", () => {
    expect(new Set(ANALYTICS_SCENARIOS.map((scenario) => scenario.id)).size).toBe(ANALYTICS_SCENARIOS.length);
    const queries = ANALYTICS_SCENARIOS.flatMap((scenario) => [...scenario.queries]);
    expect(new Set(queries.map((query) => query.id)).size).toBe(queries.length);
    for (const scenario of ANALYTICS_SCENARIOS) {
      expect(scenario.denominator.length).toBeGreaterThan(30);
      expect(scenario.fallback.question.length).toBeGreaterThan(30);
      expect(scenario.explore.steps.length).toBeGreaterThan(0);
      expect(scenario.limits.length).toBeGreaterThan(0);
      for (const event of scenario.eventSequence) {
        expect(event === "session_start" || Object.hasOwn(ANALYTICS_EVENTS, event)).toBe(true);
      }
    }
  });

  it("exports safe copyable exact-filter recipes with complete matching date windows", () => {
    for (const scenario of ANALYTICS_SCENARIOS) {
      for (const query of scenario.queries) {
        expect(query.endpoint).toBe("https://analyticsdata.googleapis.com/v1beta/properties/{PROPERTY_ID}:runReport");
        expect(query.request.dateRanges).toEqual([{ startDate: `${scenario.dateWindow.lookbackDays}daysAgo`, endDate: "yesterday" }]);
        const filter = query.request.dimensionFilter.filter;
        expect(filter.fieldName).toBe("eventName");
        if ("stringFilter" in filter) {
          expect(filter.stringFilter.matchType).toBe("EXACT");
          expect(filter.stringFilter.caseSensitive).toBe(true);
          expect(Object.hasOwn(ANALYTICS_EVENTS, filter.stringFilter.value)).toBe(true);
        } else {
          expect(filter.inListFilter.caseSensitive).toBe(true);
          expect(filter.inListFilter.values.every((name) => Object.hasOwn(ANALYTICS_EVENTS, name))).toBe(true);
        }
        expect(query.request.limit).toBe("100");
        expect(query.request.offset).toBe("0");
        expect(JSON.stringify(query)).not.toMatch(/Bearer |api_secret|client_id|user_id|workspace_id/);
        for (const definition of query.customDefinitions) {
          expect(ANALYTICS_CUSTOM_DIMENSIONS).toContain(definition.replace("customEvent:", ""));
        }
      }
    }
  });

  it("does not mix item grain with transaction metrics or claim activity reports are ordered funnels", () => {
    for (const scenario of ANALYTICS_SCENARIOS) {
      for (const query of scenario.queries) {
        if (query.request.dimensions.some((dimension) => ["itemId", "itemName", "itemListId"].includes(dimension.name))) {
          expect(query.grain).toBe("items");
          expect(query.request.metrics.map((metric) => metric.name)).not.toContain("ecommercePurchases");
          expect(query.request.metrics.map((metric) => metric.name)).not.toContain("totalUsers");
        }
      }
      if (scenario.explore.technique === "funnel") {
        expect(scenario.dateWindow.stepWithinDays).toBeGreaterThan(0);
        expect(scenario.explore.metrics).toEqual(["activeUsers"]);
        expect(scenario.explore.steps.join(" ")).toContain("previous step");
        expect(scenario.limits.join(" ")).toContain("truncate");
        expect(scenario.queries.every((query) => query.apiVersion === "v1beta" && query.limitations.some((limit) => limit.includes("do not prove event order")))).toBe(true);
      }
    }
  });

  it("keeps machine/mail operations outside GA and uses Property-only actions for observed scenarios", () => {
    const machine = getAnalyticsScenario("machine_operations");
    expect(machine?.propertyAction).toBeNull();
    expect(machine?.queries).toEqual([]);
    for (const scenario of ANALYTICS_SCENARIOS.filter((scenario) => scenario.id !== "machine_operations")) {
      expect(scenario.propertyAction).toEqual({ resourceKind: "analytics", action: "reports", scope: "property", directExploreLink: false });
    }
    expect(getAnalyticsScenario("__proto__")).toBeNull();
    expect(getAnalyticsScenario("unknown")).toBeNull();
  });

  it("pins relationship, checkout, refund and exposure denominators to their actual meaning", () => {
    expect(getAnalyticsScenario("collaboration")?.limits.join(" ")).toContain("cannot join sender and recipient");
    expect(getAnalyticsScenario("checkout_funnel")?.dateWindow.stepWithinDays).toBe(7);
    expect(getAnalyticsScenario("refund_trend")?.explore.steps.join(" ")).toContain("earlier window");
    expect(getAnalyticsScenario("content_actions")?.denominator).toContain("not a button CTR");
    expect(getAnalyticsScenario("site_search")?.eventSequence).toEqual(["site_search"]);
  });
});

describe("required scenario and exact query coverage", () => {
  it("keeps automatic tag events separate and ignores optional extension steps", () => {
    const acquisition = getAnalyticsScenario("acquisition")!;
    expect(getAnalyticsScenarioCoverage(acquisition)).toMatchObject({ status: "wired", automaticEvents: ["session_start"], extensionEvents: [] });
    const authentication = getAnalyticsScenario("authentication")!;
    expect(getAnalyticsScenarioCoverage({ ...authentication, optionalEvents: ["site_search"] })).toMatchObject({ status: "wired", extensionEvents: [] });
    expect(getAnalyticsScenarioCoverage(getAnalyticsScenario("machine_operations")!).status).toBe("operational");
  });

  it("does not promote a partial scenario when its exact subset query is wired", () => {
    const browsing = getAnalyticsScenario("catalog_browsing")!;
    expect(getAnalyticsScenarioCoverage(browsing)).toMatchObject({ status: "partial", extensionEvents: ["view_item"] });
    expect(getAnalyticsQueryCoverage(browsing.queries.find(({ id }) => id === "list_exposure")!)).toMatchObject({ status: "wired", wiredEvents: ["view_item_list"], extensionEvents: [] });
    expect(getAnalyticsQueryCoverage(browsing.queries.find(({ id }) => id === "item_details")!).status).toBe("product_extension");
    const checkout = getAnalyticsScenario("checkout_funnel")!;
    expect(getAnalyticsQueryCoverage(checkout.queries[0])).toMatchObject({ status: "partial", wiredEvents: ["begin_checkout", "purchase"], extensionEvents: ["view_item"] });
  });

  it("defines acquisition as explicit workspace adoption rather than bootstrap or first value", () => {
    const acquisition = getAnalyticsScenario("acquisition")!;
    expect(acquisition.title).toContain("explicit workspace adoption");
    expect(acquisition.eventSequence).toContain("workspace_created");
    expect(acquisition.limits.join(" ")).toContain("bootstrap");
  });
});
