/** @aiPurpose Select native analysis scenarios and serialize recipes without changing their query semantics. */
import { ANALYTICS_SCENARIOS, type AnalyticsScenario, ANALYTICS_EVENTS, ANALYTICS_EVENT_NAMES, type AnalyticsEventName } from "@xsaas/saas-server/modules/analytics/index.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";

export const ANALYTICS_VIEWS = ["analysis", "queries", "events"] as const;

/** @aiPurpose Discover events through native classification, source wiring and translated meaning. @aiUsage Filters only select registry names; they never redefine event metadata. */
export function filterAnalyticsEvents({ query, category, source, wiring, text }: {
  query: string;
  category: string | null;
  source: string | null;
  wiring: string | null;
  text: (name: AnalyticsEventName) => string;
}): readonly AnalyticsEventName[] {
  const search = query.trim().toLocaleLowerCase();
  return ANALYTICS_EVENT_NAMES.filter((name) => {
    const definition = ANALYTICS_EVENTS[name];
    return (!category || definition.category === category)
      && (!source || definition.source === source)
      && (!wiring || definition.wiring.status === wiring)
      && [name, definition.category, definition.source, definition.wiring.status, ...definition.requiredCapabilities,
        ...definition.required, ...definition.optional, ...definition.wiring.locations, text(name)].join(" ").toLocaleLowerCase().includes(search);
  });
}

/** @aiPurpose Filter the complete native catalog using translated discovery text and exact machine fields. @aiUsage Supply current locale text; filtering never changes a recipe. */
export function filterAnalyticsScenarios({ query, category, text }: {
  query: string;
  category: string | null;
  text: (scenario: AnalyticsScenario) => string;
}): readonly AnalyticsScenario[] {
  const search = query.trim().toLocaleLowerCase();
  return ANALYTICS_SCENARIOS.filter((scenario) => {
    if (category && scenario.category !== category) {
      return false;
    }
    const fields = ANALYTICS_EVENT_NAMES.filter((name) => scenario.eventSequence.some((event) => event === name))
      .flatMap((name) => [...ANALYTICS_EVENTS[name].required, ...ANALYTICS_EVENTS[name].optional]);
    return [scenario.id, ...scenario.eventSequence, ...scenario.explore.dimensions, ...scenario.explore.metrics,
      ...scenario.queries.map((query) => query.id), ...fields, text(scenario)].join(" ").toLocaleLowerCase().includes(search);
  });
}

/** @aiPurpose Resolve explicit selection without silently replacing an invalid or filtered scenario. @aiUsage A missing selection defaults to the first visible native scenario. */
export function selectAnalyticsScenario({ id, scenarios }: { id: string | null; scenarios: readonly AnalyticsScenario[] }): AnalyticsScenario | null {
  return (id ? scenarios.find((scenario) => scenario.id === id) : scenarios[0]) ?? null;
}

/** @aiPurpose Follow the native scenario's declared resource action while retaining resolver fallback semantics. @aiUsage Never build a URL or promote a service link to Property scope. */
export function selectScenarioResources({ scenario, resources }: { scenario: AnalyticsScenario | null; resources: readonly ExternalResource[] }): readonly ExternalResource[] {
  const action = scenario?.propertyAction;
  if (!action) {
    return [];
  }
  return resources.filter((resource) => resource.kind === action.resourceKind)
    .map((resource) => ({ ...resource, actions: resource.actions.filter((candidate) => candidate.id === action.action) }))
    .filter((resource) => resource.actions.length > 0);
}

/** @aiPurpose Copy exactly the native Data API request body. @aiUsage Send the JSON to the separately displayed native endpoint with your own authorized credentials. */
export function serializeAnalyticsQuery(request: AnalyticsScenario["queries"][number]["request"]): string {
  return JSON.stringify(request, null, 2);
}

/** @aiPurpose Use the displayed localized analysis facts as the clipboard recipe. @aiUsage Pass the same labeled sections rendered by the analysis block. */
export function serializeExploreRecipe(sections: readonly { label: string; value: string }[]): string {
  return sections.map(({ label, value }) => `${label}\n${value}`).join("\n\n");
}
