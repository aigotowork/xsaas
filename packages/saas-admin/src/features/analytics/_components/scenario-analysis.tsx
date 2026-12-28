/** @aiPurpose Present a complete analysis question, observation population, Explore procedure and authoritative fallback. */
"use client";
import { clientAdminAnalyticsMessages } from "@xsaas/app/generated/i18n/messages.ts";

import { Alert, Button, Card, Descriptions, Flex, Tag, Typography } from "antd";
import { CopyIcon as Copy } from "@xsaas/ui/assets/families/icons/actions.ts";
import { useAdminCopy } from "@xsaas/saas-admin/features/_components/console/use-admin-copy.ts";
import { useMessages } from "@xsaas/i18n/client.ts";
import { Link } from "@xsaas/saas-client/runtime/navigation.tsx";
import { getAnalyticsScenarioCoverage, type AnalyticsScenario } from "@xsaas/saas-server/modules/analytics/index.ts";
import { serializeExploreRecipe } from "../presentation";
import { useScenarioCopy } from "./scenario-copy";
import { SourceCoverage } from "./source-coverage";

/** @aiPurpose Analyze the selected native scenario and copy exactly its displayed GA instructions. @aiUsage Render under the administration provider; no report is executed. */
export function ScenarioAnalysis({ scenario }: { scenario: AnalyticsScenario }) {
  const t = useMessages(clientAdminAnalyticsMessages);
  const copy = useScenarioCopy(scenario);
  const clipboard = useAdminCopy();
  const coverage = getAnalyticsScenarioCoverage(scenario);
  const conversion = scenario.dateWindow.stepWithinDays
    ? t.conversionValue( { days: scenario.dateWindow.stepWithinDays }) : t.notSpecified();
  const filters = scenario.queries.map((query) => ({ id: query.id, filter: query.request.dimensionFilter }));
  const prerequisites = coverage.requiredCapabilities.map((capability) => t.format(`capabilities.${capability}`)).join(", ") || t.noCapabilities();
  const sections = [
    { label: copy.title, value: copy.question },
    { label: t.sourceCoverage(), value: [t.format(`coverage.${coverage.status}`), ...coverage.extensionEvents].join(" · ") },
    { label: t.producerScope(), value: coverage.limitations.map((limit) => t.format(`wiringNotes.${limit}`)).join("\n") },
    { label: t.prerequisites(), value: prerequisites },
    { label: t.denominator(), value: copy.denominator },
    { label: t.dateWindow(), value: copy.window },
    { label: t.conversionWindow(), value: conversion },
    { label: t.technique(), value: t.format(`techniques.${scenario.explore.technique}`) },
    { label: t.dimensions(), value: scenario.explore.dimensions.join(", ") },
    { label: t.metrics(), value: scenario.explore.metrics.join(", ") },
    { label: t.customDefinitions(), value: t.customDefinitionSetup() },
    { label: t.filters(), value: JSON.stringify(filters, null, 2) },
    { label: t.exploreSteps(), value: copy.steps.map((step, index) => `${index + 1}. ${step}`).join("\n") },
    { label: t.limitations(), value: [scenario.propertyAction ? t.observationLimit() : "", ...copy.limits].filter(Boolean).join("\n") },
    { label: `${t.fallback()} · ${scenario.fallback.system}`, value: copy.fallback },
  ];

  return (
    <Card size="small" title={<h2 className="m-0 text-base">{copy.title}</h2>} extra={
      <Button icon={<Copy size={14} aria-hidden="true" />} onClick={() => { void clipboard.copy({ value: serializeExploreRecipe(sections) }); }}>
        {t.copySteps()}
      </Button>
    }>
      <Typography.Paragraph>{copy.question}</Typography.Paragraph>
      <SourceCoverage coverage={coverage} automaticEvents={coverage.automaticEvents} />
      <Descriptions size="small" bordered column={{ xs: 1, sm: 2 }} items={[
        { key: "unit", label: t.unit(), children: t.format(`units.${scenario.unit}`) },
        { key: "technique", label: t.technique(), children: t.format(`techniques.${scenario.explore.technique}`) },
        { key: "window", label: t.dateWindow(), children: copy.window },
        { key: "conversion", label: t.conversionWindow(), children: conversion },
        { key: "denominator", label: t.denominator(), span: "filled", children: copy.denominator },
      ]} />
      <Typography.Title level={3} className="text-base">{t.events()}</Typography.Title>
      <Flex wrap gap="small" align="center">
        {scenario.eventSequence.map((name, index) => <Tag key={name}>
          {scenario.explore.technique === "funnel" ? `${index + 1}. ` : ""}
          {name === "session_start" ? name : <Link href={`/admin/analytics?view=events&scenario=${scenario.id}&q=${name}`} aria-label={t.inspectEvent( { event: name })} className="underline underline-offset-4">{name}</Link>}
        </Tag>)}
        {scenario.eventSequence.length === 0 && <Typography.Text type="secondary">{t.noGaEvents()}</Typography.Text>}
      </Flex>
      {scenario.optionalEvents && <Typography.Paragraph type="secondary">{t.optionalEvents()}: <code>{scenario.optionalEvents.join(", ")}</code></Typography.Paragraph>}
      <Typography.Title level={3} className="text-base">{t.prerequisites()}</Typography.Title>
      <Typography.Paragraph>{prerequisites}</Typography.Paragraph>
      <Typography.Paragraph type="secondary">{t.wiringUnverified()}</Typography.Paragraph>
      <Typography.Title level={3} className="text-base">{t.exploreSteps()}</Typography.Title>
      <ol className="space-y-2 ps-5">{copy.steps.map((step) => <li key={step}>{step}</li>)}</ol>
      <Descriptions size="small" column={1} items={[
        { key: "dimensions", label: t.dimensions(), children: <code className="break-all">{scenario.explore.dimensions.join(", ") || t.none()}</code> },
        { key: "metrics", label: t.metrics(), children: <code className="break-all">{scenario.explore.metrics.join(", ") || t.none()}</code> },
      ]} />
      {scenario.explore.dimensions.some((dimension) => dimension.startsWith("customEvent:")) && <Typography.Paragraph type="secondary">{t.customDefinitionSetup()}</Typography.Paragraph>}
      {filters.length > 0 && <details><summary>{t.filters()}</summary><pre className="analytics-recipe" tabIndex={0}>{JSON.stringify(filters, null, 2)}</pre></details>}
      <Typography.Title level={3} className="text-base">{t.limitations()}</Typography.Title>
      <ul className="space-y-2 ps-5">{copy.limits.map((limit) => <li key={limit}>{limit}</li>)}</ul>
      <Alert type="info" showIcon message={`${t.fallback()} · ${scenario.fallback.system}`} description={copy.fallback} />
    </Card>
  );
}
