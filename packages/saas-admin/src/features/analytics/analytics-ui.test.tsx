/** @aiPurpose Verify localized analysis/query/event views and honest resolver/status rendering without a browser. */
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";
import { NuqsTestingAdapter } from "nuqs/adapters/testing";
import { describe, expect, test, vi } from "vitest";
import { AdminConsoleProvider } from "@xsaas/saas-admin/features/_components/console/console-provider.tsx";
import type { AnalyticsConfigurationSummary } from "@xsaas/app/config/contracts.ts";
import { LOCALES, type Locale } from "@xsaas/app/config/i18n/config.ts";
import { clientAdminAnalyticsMessages, clientAdminResourcesMessages } from "@xsaas/app/generated/i18n/messages.ts";
import { loadCatalog } from "@xsaas/i18n/message-catalogs.ts";
import { AppIntlProvider } from "@xsaas/i18n/provider.tsx";
import { getPathname } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getMessages } from "@xsaas/i18n/translator.ts";
import { ANALYTICS_SCENARIOS, type AnalyticsScenario, ANALYTICS_EVENT_NAMES, getAnalyticsScenarioCoverage, getAnalyticsQueryCoverage } from "@xsaas/saas-server/modules/analytics/index.ts";

import { resolveExternalResources, type ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { AnalyticsScreen } from "./analytics-screen";
import { AnalyticsStatus } from "./_components/analytics-status";
import { EventContracts } from "./_components/event-contracts";
import { ScenarioAnalysis } from "./_components/scenario-analysis";
import { ScenarioQueries } from "./_components/scenario-queries";
import { SourceCoverage } from "./_components/source-coverage";

vi.mock("@xsaas/saas-client/runtime/navigation.tsx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@xsaas/saas-client/runtime/navigation.tsx")>()),
  usePathname: () => "/admin/analytics",
}));

const configuration: AnalyticsConfigurationSummary = { enabled: false, browserEnabled: false, serverEnabled: false, state: "off", missingKeys: [] };
const scenarios: readonly AnalyticsScenario[] = ANALYTICS_SCENARIOS;

describe.each(LOCALES)("analytics UI in %s", (locale) => {
  test.each(scenarios)("renders $id analysis with native metrics, per-step windows and translated fallback", async (scenario) => {
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    const html = await renderUi({ locale, children: <ScenarioAnalysis scenario={scenario} /> });
    expect(html).toContain(htmlText(copy.scenarios[scenario.id].title));
    expect(html).toContain(htmlText(copy.scenarios[scenario.id].denominator));
    expect(html).toContain(htmlText(copy.scenarios[scenario.id].fallback));
    for (const metric of scenario.explore.metrics) {
      expect(html).toContain(metric);
    }
    for (const name of scenario.eventSequence) {
      if (name !== "session_start") {
        expect(html).toContain(`href="${htmlText(getPathname({ href: `/admin/analytics?view=events&scenario=${scenario.id}&q=${name}`, locale }))}"`);
      }
    }
    for (const step of copy.scenarios[scenario.id].steps.split("\n")) {
      expect(html).toContain(htmlText(step));
    }
    if (scenario.dateWindow.stepWithinDays) {
      const msg = await getMessages({ locale, module: clientAdminAnalyticsMessages });
      expect(html).toContain(htmlText(msg.conversionValue({ days: scenario.dateWindow.stepWithinDays })));
    }
  });

  test.each(scenarios)("$id query view renders exact native body including full filter and unmodified endpoint", async (scenario) => {
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    const html = await renderUi({ locale, children: <ScenarioQueries scenario={scenario} /> });
    if (scenario.queries.length === 0) {
      expect(html).toContain(htmlText(copy.scenarios[scenario.id].fallback));
    }
    for (const query of scenario.queries) {
      expect(html).toContain(htmlText(query.endpoint));
      expect(html).toContain(htmlText(JSON.stringify(query.request, null, 2)));
      expect(html).toContain(htmlText(copy.copyJson));
      expect(html).not.toContain("#/p");
    }
  });

  test("event contracts remain searchable by translated fact and exact field", async () => {
    const name = ANALYTICS_EVENT_NAMES[0];
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    const html = await renderUi({ locale, children: <EventContracts query={name.toUpperCase()} /> });
    expect(html).toContain(htmlText(copy.eventFacts[name]));
    expect(html).toContain("page_location");
    const empty = await renderUi({ locale, children: <EventContracts query="not-in-the-native-catalog" /> });
    expect(empty).toContain(htmlText(copy.emptyEvents));
  });

  test("local missing data stays unavailable and Property access preserves resolver destinations with local disclosure", async () => {
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    const resourceCopy = await getMessages({ locale, module: clientAdminResourcesMessages });
    for (const propertyId of [undefined, "G-INVALID", "123456789"]) {
      const resources = analyticsResources(propertyId);
      const resource = resources[0];
      const html = await renderUi({ locale, children: <AnalyticsStatus configuration={configuration} delivery={{ available: false }} resources={resources} /> });
      expect(html).toContain(htmlText(copy.states.off));
      expect(html).toContain(htmlText(copy.deliveryNotAvailable));
      expect(html).toContain(htmlText(copy.observationLimit));
      expect(html).toContain(`aria-label="${htmlText(`${resourceCopy.technicalDetails()}: ${resourceCopy.kinds.analytics.name()}`)}"`);
      expect(html).toContain('aria-expanded="false"');
      expect(html).toContain(htmlText(resource.target.name ?? resourceCopy.unidentified()));
      for (const action of resource.actions) {
        expect(html).toContain(`href="${action.href}"`);
        expect(html).toContain('target="_blank"');
        expect(html).toContain('rel="noopener noreferrer"');
        for (const key of action.missingKeys) {
          expect(html).not.toContain(key);
        }
      }
      expect(html).not.toContain("G-INVALID");
    }
  });

  test("URL parameters choose query view and preserve an explicit invalid selection", async () => {
    const selected = scenarios.find((scenario) => scenario.queries.length > 0)!;
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    const html = await renderUi({ locale, searchParams: { view: "queries", scenario: selected.id }, children: <AnalyticsScreen configuration={configuration} delivery={{ available: false }} resources={[]} /> });
    expect(html).toContain(htmlText(JSON.stringify(selected.queries[0].request, null, 2)));
    const invalid = await renderUi({ locale, searchParams: { scenario: "missing-scene" }, children: <AnalyticsScreen configuration={configuration} delivery={{ available: false }} resources={[]} /> });
    expect(invalid).toContain(htmlText(copy.unknownScenario));
  });

  test("configuration states stay separate from transport counts and never render credential values", async () => {
    const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
    for (const state of ["off", "incomplete", "configured-to-attempt"] as const) {
      const input = {
        ...configuration, state, enabled: state !== "off", browserEnabled: state !== "off", serverEnabled: state === "configured-to-attempt",
        missingKeys: state === "incomplete" ? ["FIXTURE_MISSING_KEY"] : [],
        measurementId: "G-DO-NOT-RENDER", apiSecret: "private-secret-value", userId: "private-user-value", payload: { content: "private-queue-value" },
      };
      const html = await renderUi({ locale, children: <AnalyticsStatus configuration={input} delivery={{ available: true, counts: { pending: 3, retry: 2, accepted: 8, unknown: 1, skipped: 0, expired: 0 } }} resources={[]} /> });
      expect(html).toContain(htmlText(copy.states[state]));
      expect(html).toContain(htmlText(copy.deliverySnapshot));
      if (state === "incomplete") {
        expect(html).toContain(input.missingKeys[0]);
      }
      for (const value of [input.measurementId, input.apiSecret, input.userId, input.payload.content]) {
        expect(html).not.toContain(value);
      }
    }
  });
});

async function renderUi({ locale, children, searchParams }: { locale: Locale; children: ReactNode; searchParams?: Record<string, string> }) {
  const messages = await loadCatalog(locale);
  return renderToStaticMarkup(<AppIntlProvider locale={locale} messages={messages}><AdminConsoleProvider><NuqsTestingAdapter searchParams={searchParams}>{children}</NuqsTestingAdapter></AdminConsoleProvider></AppIntlProvider>);
}

function htmlText(value: string) {
  return renderToStaticMarkup(<>{value}</>);
}

function analyticsResources(propertyId?: string): readonly ExternalResource[] {
  return resolveExternalResources({ input: {
    cloudflare: { metadata: { databases: [], namespaces: [], buckets: [], queues: [], images: false, email: false } },
    stripe: { mode: "test", priceKeys: [] }, google: { analyticsPropertyId: propertyId }, github: {},
  } }).filter((resource) => resource.kind === "analytics");
}

test.each(LOCALES)("%s distinguishes partial scenario coverage from wired subset query coverage", async (locale) => {
  const copy = (await loadCatalog(locale)).Client.Admin.Analytics;
  const browsing = scenarios.find(({ id }) => id === "catalog_browsing")!;
  const partial = await renderUi({ locale, children: <SourceCoverage coverage={getAnalyticsScenarioCoverage(browsing)} /> });
  expect(partial).toContain(htmlText(copy.coverage.partial));
  expect(partial).toContain("view_item");
  expect(partial).toContain(htmlText(copy.wiringNotes.product_detail_required));
  const query = browsing.queries.find(({ id }) => id === "list_exposure")!;
  const wired = await renderUi({ locale, children: <SourceCoverage coverage={getAnalyticsQueryCoverage(query)} /> });
  expect(wired).toContain(htmlText(copy.coverage.wired));
  expect(wired).not.toContain(htmlText(copy.wiringNotes.product_detail_required));
  const acquisition = scenarios.find(({ id }) => id === "acquisition")!;
  const coverage = getAnalyticsScenarioCoverage(acquisition);
  const automatic = await renderUi({ locale, children: <SourceCoverage coverage={coverage} automaticEvents={coverage.automaticEvents} /> });
  expect(automatic).toContain("session_start");
  expect(automatic).toContain(htmlText(copy.automaticEventDependency));
});
