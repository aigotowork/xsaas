/** @aiPurpose Coordinate URL-persisted scenario discovery, analysis, Data API recipes and event contracts. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Button, Empty, Flex, Input, Menu, Select, Tabs, Typography } from "antd";
import { parseAsString, parseAsStringLiteral, useQueryStates } from "nuqs";
import { SEARCH_QUERY_MAX_LENGTH } from "@xsaas/app/config/constants.ts";
import type { AnalyticsConfigurationSummary } from "@xsaas/app/config/contracts.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { ANALYTICS_SCENARIOS, ANALYTICS_EVENT_CATEGORIES, ANALYTICS_EVENT_SOURCES, ANALYTICS_WIRING_STATUSES, type AnalyticsDeliveryStatus } from "@xsaas/saas-server/modules/analytics/index.ts";
import type { ExternalResource } from "@xsaas/saas-server/modules/external-resources/index.ts";
import { AnalyticsStatus } from "./_components/analytics-status";
import { EventContracts } from "./_components/event-contracts";
import { ScenarioAnalysis } from "./_components/scenario-analysis";
import { ScenarioQueries } from "./_components/scenario-queries";
import { AnalyticsFrame } from "./_layouts/analytics-frame";
import { ANALYTICS_VIEWS, filterAnalyticsScenarios, selectAnalyticsScenario, selectScenarioResources } from "./presentation";

const CATEGORIES = [...new Set(ANALYTICS_SCENARIOS.map((scenario) => scenario.category))];
const PARSERS = {
  view: parseAsStringLiteral(ANALYTICS_VIEWS).withDefault("analysis"),
  scenario: parseAsString,
  category: parseAsStringLiteral(CATEGORIES),
  source: parseAsStringLiteral(ANALYTICS_EVENT_SOURCES),
  wiring: parseAsStringLiteral(ANALYTICS_WIRING_STATUSES),
  q: parseAsString.withDefault(""),
};

/** @aiPurpose Keep selection and discovery stable across view switches, refresh and shared links. @aiUsage The route loader supplies authorized safe status DTOs inside NuqsAdapter and AdminPage. */
export function AnalyticsScreen({ configuration, delivery, resources }: AnalyticsScreenProps) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const [filters, setFilters] = useQueryStates(PARSERS, { history: "replace", shallow: true });
  const scenarios = filterAnalyticsScenarios({ query: filters.q, category: filters.category, text: (scenario) => `${t.format(`scenarios.${scenario.id}.title`)} ${t.format(`scenarios.${scenario.id}.question`)}` });
  const selected = selectAnalyticsScenario({ id: filters.scenario, scenarios });
  const linkedResources = filters.view === "events" ? resources : selectScenarioResources({ scenario: selected, resources });
  const reset = () => {
    void setFilters({ q: "", category: null, source: null, wiring: null, scenario: null });
  };
  const chooseScenario = (id: string) => {
    void setFilters({ scenario: id });
  };
  const navigation = filters.view !== "events" ? <ScenarioDirectory scenarios={scenarios} selected={selected} chooseScenario={chooseScenario} /> : undefined;

  return (
    <AnalyticsFrame status={<AnalyticsStatus configuration={configuration} delivery={delivery} resources={linkedResources} />}
      controls={<AnalyticsControls filters={filters} setFilters={setFilters} reset={reset} />} navigation={navigation}>
      <AnalyticsContent filters={filters} selected={selected} empty={scenarios.length === 0} reset={reset} />
    </AnalyticsFrame>
  );
}

function AnalyticsControls({ filters, setFilters, reset }: { filters: AnalyticsFilters; setFilters: SetAnalyticsFilters; reset: () => void }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  return (
    <div className="space-y-3">
      <Tabs activeKey={filters.view} onChange={(view) => {
        const selectedView = ANALYTICS_VIEWS.find((value) => value === view);
        if (selectedView) {
          const category = selectedView === "events" && !ANALYTICS_EVENT_CATEGORIES.some((value) => value === filters.category) ? null : filters.category;
          void setFilters({ view: selectedView, category });
        }
      }} items={ANALYTICS_VIEWS.map((key) => ({ key, label: t.format(`views.${key}`) }))} />
      <Flex wrap gap="small" align="center" role="search" aria-label={t.filters()}>
        <Input className="max-w-md" aria-label={t.search()} value={filters.q} maxLength={SEARCH_QUERY_MAX_LENGTH} allowClear placeholder={t.search()}
          onChange={(event) => { void setFilters({ q: event.target.value, scenario: null }); }} />
        <Select className="min-w-48" aria-label={t.category()} allowClear value={filters.category} placeholder={t.allCategories()} virtual={false}
          options={(filters.view === "events" ? ANALYTICS_EVENT_CATEGORIES : CATEGORIES).map((category) => ({ value: category, label: t.format(`categories.${category}`) }))}
          onChange={(category: typeof filters.category | undefined) => { void setFilters({ category: category ?? null, scenario: null }); }} />
        {filters.view === "events" && <>
          <Select className="min-w-48" aria-label={t.eventSource()} allowClear value={filters.source} placeholder={t.allSources()} virtual={false}
            options={ANALYTICS_EVENT_SOURCES.map((source) => ({ value: source, label: t.format(`sources.${source}`) }))}
            onChange={(source: typeof filters.source | undefined) => { void setFilters({ source: source ?? null }); }} />
          <Select className="min-w-48" aria-label={t.sourceCoverage()} allowClear value={filters.wiring} placeholder={t.allWiring()} virtual={false}
            options={ANALYTICS_WIRING_STATUSES.map((wiring) => ({ value: wiring, label: t.format(`wiring.${wiring}`) }))}
            onChange={(wiring: typeof filters.wiring | undefined) => { void setFilters({ wiring: wiring ?? null }); }} />
        </>}
        <Button onClick={reset} disabled={!filters.q && !filters.category && !filters.source && !filters.wiring && !filters.scenario}>{t.reset()}</Button>
      </Flex>
    </div>
  );
}

function ScenarioDirectory({ scenarios, selected, chooseScenario }: {
  scenarios: ReturnType<typeof filterAnalyticsScenarios>; selected: ReturnType<typeof selectAnalyticsScenario>; chooseScenario: (id: string) => void;
}) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const options = scenarios.map((scenario) => ({ value: scenario.id, label: t.format(`scenarios.${scenario.id}.title`) }));
  return (
    <nav aria-label={t.scenarioDirectory()}>
      <Typography.Paragraph aria-live="polite">{t.scenarioCount( { count: scenarios.length })}</Typography.Paragraph>
      <div className="analytics-desktop-selector"><Menu mode="inline" selectedKeys={selected ? [selected.id] : []} items={options.map(({ value, label }) => ({ key: value, label: <span className="whitespace-normal">{label}</span> }))} onClick={({ key }) => { chooseScenario(key); }} /></div>
      <Select className="analytics-mobile-selector w-full" aria-label={t.scenarioDirectory()} value={selected?.id} placeholder={t.chooseScenario()} options={options} virtual={false} onChange={chooseScenario} />
    </nav>
  );
}

function AnalyticsContent({ filters, selected, empty, reset }: { filters: AnalyticsFilters; selected: ReturnType<typeof selectAnalyticsScenario>; empty: boolean; reset: () => void }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  if (filters.view === "events") {
    return <EventContracts query={filters.q} category={filters.category} source={filters.source} wiring={filters.wiring} />;
  }
  if (selected) {
    return filters.view === "queries" ? <ScenarioQueries scenario={selected} /> : <ScenarioAnalysis scenario={selected} />;
  }
  return (
    <Empty description={empty ? t.emptyScenarios() : t.unknownScenario()}><Button onClick={reset}>{t.reset()}</Button></Empty>
  );
}

type AnalyticsFilters = ReturnType<typeof useQueryStates<typeof PARSERS>>[0];
type SetAnalyticsFilters = ReturnType<typeof useQueryStates<typeof PARSERS>>[1];

interface AnalyticsScreenProps {
  configuration: AnalyticsConfigurationSummary;
  delivery: AnalyticsDeliveryStatus["delivery"];
  resources: readonly ExternalResource[];
}
